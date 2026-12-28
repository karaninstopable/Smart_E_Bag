// Smart E-Bag firmware
// Hardware: ESP32 DevKit (30-pin) + 0.96" SSD1306 OLED (I2C) + HW-147 (PN532, I2C mode)
//           + buzzer + LED + 2 push buttons + slide power switch
//           + TP4056 (HW-373) charger + MT3608 (HW-045) boost -> ESP32 VIN (5 V), 3.7 V 1800 mAh LiPo.
//
// What it does:
//   1. Shows a one-time login QR on the OLED (new one every ~2 min).
//   2. The phone app scans it -> session starts, OLED shows name, items, total, wallet balance.
//   3. Each tag read adds/removes the item (POST /api/rfid/scan). Buzzer + LED give feedback.
//   4. When the session ends (checkout / log off / timeout) it shows "Thank you" and a new QR.
//
// Buttons:
//   BUTTON1 (GPIO32): hold 2 s = reset bag (ends any session, new QR).
//   BUTTON2 (GPIO33): on the QR screen = TAG READER mode (shows each tag's UID so you can
//                     type it into a product's RFID field). Press again to leave.
//                     While shopping = refresh the screen.
//
// Libraries (Library Manager): Adafruit SSD1306, Adafruit GFX, Adafruit PN532, Adafruit BusIO,
//                              ArduinoJson v7.  Board package: esp32 by Espressif, v3.x.
//
// Wiring: OLED + HW-147 share 3V3, GND, SDA=GPIO21, SCL=GPIO22.
//         HW-147 must be in I2C mode (DIP switch on the board; see its table).
//         Buzzer -> BUZZER_PIN, LED (+ resistor) -> LED_PIN, buttons between pin and GND.
//         ADJUST THE PIN NUMBERS BELOW to match how you soldered the perfboard.

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Adafruit_PN532.h>
#include <ArduinoJson.h>

// ---- CONFIG ----
const char* WIFI_SSID     = "karan";
const char* WIFI_PASSWORD = "karan9605";
const char* API_BASE      = "http://10.14.128.245:5000/api";   // laptop running the backend
const char* DEVICE_ID     = "BAG-ESP01";
const char* DEVICE_SECRET = "aec16a2c549d6cb9c734cee40c11f837af42d54f36ba1b82";

// ---- PINS ----
#define I2C_SDA       21
#define I2C_SCL       22
#define BUTTON_PIN    32   // hold 2 s = reset bag
#define BUTTON2_PIN   33   // tag reader mode / refresh
#define LED_PIN       26
#define BUZZER_PIN    25
#define BUZZER_ACTIVE 1    // 1 = active buzzer (beeps when powered), 0 = passive (needs a tone)
#define OLED_ADDR     0x3C // try 0x3D if the screen stays blank

Adafruit_SSD1306 oled(128, 64, &Wire, -1);
Adafruit_PN532 nfc(-1, -1, &Wire);   // I2C, no IRQ/RESET pins wired

enum State { SHOW_QR, IN_USE, READER_MODE };
State state = SHOW_QR;
String pairToken = "";
unsigned long qrExpiresAt = 0, lastPoll = 0, lastState = 0, buttonDownAt = 0, ledAt = 0;
String lastMsg = "Scan items";
String lastUid = "";
unsigned long lastSeenAt = 0;
bool tagLatched = false;     // true while a tag is still on the reader (prevents repeat toggling)
bool forceReset = false;
bool ledOn = false;
bool btn2Prev = false;
unsigned long btn2At = 0;

// ---------- feedback ----------
void beep(int ms, int freq = 2500) {
#if BUZZER_ACTIVE
  digitalWrite(BUZZER_PIN, HIGH); delay(ms); digitalWrite(BUZZER_PIN, LOW);
#else
  tone(BUZZER_PIN, freq, ms); delay(ms); noTone(BUZZER_PIN);
#endif
}
void beepOk()    { beep(80); }
void beepRemove(){ beep(60); delay(60); beep(60); }
void beepError() { beep(500, 400); }

// LED: blinks on the QR screen, steady while shopping, fast blink in tag reader mode.
void updateLed() {
  if (state == IN_USE) { digitalWrite(LED_PIN, HIGH); return; }
  unsigned long period = (state == READER_MODE) ? 150 : 600;
  if (millis() - ledAt > period) {
    ledAt = millis(); ledOn = !ledOn; digitalWrite(LED_PIN, ledOn);
  }
}

// ---------- network ----------
// Returns the HTTP status code (or -1 when offline) and fills doc with the JSON body.
int api(const char* method, const String& path, const String& body, JsonDocument& doc) {
  if (WiFi.status() != WL_CONNECTED) return -1;
  HTTPClient http;
  http.begin(String(API_BASE) + path);
  http.setTimeout(8000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-id", DEVICE_ID);
  http.addHeader("x-device-secret", DEVICE_SECRET);
  int code = (String(method) == "GET") ? http.GET() : http.POST(body);
  if (code > 0) deserializeJson(doc, http.getString());
  http.end();
  return code;
}

void connectWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED) {
    delay(300);
    if (millis() - start > 15000) {            // retry from scratch every 15 s
      WiFi.disconnect();
      WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
      start = millis();
    }
  }
}

// ---------- display ----------
void centerText(const String& s, int y) {
  int16_t x1, y1; uint16_t w, h;
  oled.getTextBounds(s, 0, y, &x1, &y1, &w, &h);
  oled.setCursor((128 - w) / 2, y);
  oled.print(s);
}

void showMessage(const String& a, const String& b = "") {
  oled.clearDisplay();
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextSize(1);
  centerText(a, b.length() ? 22 : 28);
  if (b.length()) centerText(b, 36);
  oled.display();
}

// Draw the QR as black modules on a white background so phone cameras can read it.
// Uses the ESP32 core's built-in esp_qrcode (no extra library needed).
void qrDisplay(esp_qrcode_handle_t qr) {
  int size = esp_qrcode_get_size(qr);
  oled.clearDisplay();
  oled.fillRect(0, 0, 128, 64, SSD1306_WHITE);
  int scale = 64 / (size + 2);   // largest whole-pixel scale that fits the 64 px height
  if (scale < 1) scale = 1;
  int ox = (128 - size * scale) / 2, oy = (64 - size * scale) / 2;
  for (int y = 0; y < size; y++)
    for (int x = 0; x < size; x++)
      if (esp_qrcode_get_module(qr, x, y))
        oled.fillRect(ox + x * scale, oy + y * scale, scale, scale, SSD1306_BLACK);
  oled.display();
}

void drawQr(const String& url) {
  esp_qrcode_config_t cfg = ESP_QRCODE_CONFIG_DEFAULT();
  cfg.display_func = qrDisplay;
  cfg.max_qrcode_version = 6;  // keep the QR small enough for the 0.96" 128x64 screen
  cfg.qrcode_ecc_level = ESP_QRCODE_ECC_LOW;
  esp_qrcode_generate(&cfg, url.c_str());
}

void showCart(const String& name, int items, float subtotal, float balance, const String& msg) {
  oled.clearDisplay();
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextSize(1);
  oled.setCursor(0, 0);  oled.print("Hi, " + name.substring(0, 14));
  oled.setCursor(0, 14); oled.print("Items: " + String(items));
  oled.setCursor(0, 26); oled.print("Total: Rs " + String(subtotal, 2));
  oled.setCursor(0, 38); oled.print("Bal:   Rs " + String(balance, 2));
  oled.setCursor(0, 54); oled.print(msg.substring(0, 21));
  oled.display();
}

// ---------- session logic ----------
bool requestPairing(bool force) {
  JsonDocument doc;
  int code = api("POST", "/devices/pairing", force ? "{\"force\":true}" : "{}", doc);
  if (code != 200 && code != 201) {
    showMessage("Server error", code < 0 ? "No WiFi" : String(code));
    return false;
  }
  pairToken = doc["data"]["token"].as<String>();
  int ttl = doc["data"]["expiresInSec"] | 120;
  qrExpiresAt = millis() + (ttl - 5) * 1000UL;
  String url = doc["data"]["qrUrl"].as<String>();
  Serial.println("QR: " + url);
  drawQr(url);
  return true;
}

// GET /devices/state; goes back to a fresh QR once the session has ended.
void refreshInUse() {
  JsonDocument doc;
  if (api("GET", "/devices/state", "", doc) != 200) return;
  if (String(doc["data"]["state"] | "") == "idle") {
    showMessage("Thank you", "Logged out");
    beep(150); delay(100); beep(150);
    delay(3500);
    state = SHOW_QR;
    pairToken = "";
    return;
  }
  JsonObject s = doc["data"]["session"];
  showCart(String(s["userName"] | "Shopper"), s["itemCount"] | 0, s["subtotal"] | 0.0, s["balance"] | 0.0, lastMsg);
}

void handleScan(const String& tag) {
  JsonDocument doc;
  int code = api("POST", "/rfid/scan", "{\"rfidTag\":\"" + tag + "\"}", doc);
  String msg = String(doc["message"] | "");
  Serial.println("Scan " + tag + " -> " + String(code) + " " + msg);

  if (code == 200) {
    bool added = String(doc["data"]["action"] | "") == "added";
    String name = String(doc["data"]["product"]["name"] | "Item");
    lastMsg = String(added ? "+ " : "- ") + name;
    if (added) beepOk(); else beepRemove();
  } else if (code == 402) {
    lastMsg = "Low balance!";
    beepError();
  } else if (code == 409) {
    lastMsg = "Payment in progress";
    beepError();
  } else if (code == 404) {
    if (msg.indexOf("No active") >= 0) { refreshInUse(); return; }  // bag went idle
    lastMsg = "Unknown tag";
    beepError();
  } else {
    lastMsg = "Error " + String(code);
    beepError();
  }
  refreshInUse();
}

String uidToString(uint8_t* uid, uint8_t len) {
  String tag = "";
  for (uint8_t i = 0; i < len; i++) {
    if (uid[i] < 0x10) tag += "0";
    tag += String(uid[i], HEX);
  }
  tag.toUpperCase();
  return tag;
}

// Reads one tag if present. Returns true and fills `tag`.
bool readTag(String& tag) {
  uint8_t uid[7];
  uint8_t uidLen = 0;
  if (nfc.readPassiveTargetID(PN532_MIFARE_ISO14443A, uid, &uidLen, 100) && uidLen > 0) {
    tag = uidToString(uid, uidLen);
    return true;
  }
  return false;
}

// ---------- buttons ----------
// Hold BUTTON1 for 2 s to end any session and show a new QR.
void checkButton() {
  if (digitalRead(BUTTON_PIN) == LOW) {
    if (buttonDownAt == 0) buttonDownAt = millis();
    else if (millis() - buttonDownAt > 2000) {
      buttonDownAt = 0;
      forceReset = true;
      state = SHOW_QR;
      pairToken = "";
      beep(300);
      showMessage("Resetting bag...");
      delay(800);
    }
  } else {
    buttonDownAt = 0;
  }
}

// True once per BUTTON2 press (debounced).
bool button2Pressed() {
  bool down = digitalRead(BUTTON2_PIN) == LOW;
  bool fired = false;
  if (down && !btn2Prev && millis() - btn2At > 250) { fired = true; btn2At = millis(); }
  btn2Prev = down;
  return fired;
}

void showReader(const String& uid) {
  oled.clearDisplay();
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextSize(1);
  centerText("TAG READER", 0);
  oled.setCursor(0, 18); oled.print(uid.length() ? "Tag UID:" : "Hold a tag here...");
  oled.setTextSize(2);
  if (uid.length()) { oled.setCursor(0, 32); oled.print(uid); }
  oled.setTextSize(1);
  oled.setCursor(0, 56); oled.print("Button2 = exit");
  oled.display();
}

// ---------- setup / loop ----------
void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(BUTTON2_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  Wire.begin(I2C_SDA, I2C_SCL);
  if (!oled.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR)) Serial.println("OLED not found");

  showMessage("Starting RFID...");
  nfc.begin();
  while (!nfc.getFirmwareVersion()) {          // retry instead of freezing forever
    showMessage("PN532 not found", "Check I2C switch");
    Serial.println("PN532 not detected (set HW-147 to I2C mode, check SDA/SCL).");
    beepError();
    delay(2000);
    nfc.begin();
  }
  nfc.SAMConfig();

  showMessage("Connecting WiFi...", WIFI_SSID);
  connectWifi();
  Serial.println("IP: " + WiFi.localIP().toString());
  showMessage("Smart E-Bag", "Ready");
  beep(100); delay(80); beep(100);
}

void loop() {
  updateLed();
  checkButton();

  if (WiFi.status() != WL_CONNECTED) {
    showMessage("WiFi lost", "Reconnecting...");
    connectWifi();
    pairToken = "";                              // fetch a fresh QR afterwards
    return;
  }

  bool b2 = button2Pressed();

  if (state == READER_MODE) {
    if (b2) { state = SHOW_QR; pairToken = ""; return; }
    String tag;
    if (readTag(tag)) {
      if (tag != lastUid) {
        lastUid = tag;
        Serial.println("TAG UID: " + tag);
        showReader(tag);
        beepOk();
      }
      lastSeenAt = millis();
    } else if (lastUid.length() && millis() - lastSeenAt > 800) {
      lastUid = "";
      showReader("");
    }
    delay(20);
    return;
  }

  if (state == SHOW_QR) {
    if (b2) {
      state = READER_MODE; lastUid = ""; showReader(""); beep(60);
      return;
    }
    if (pairToken == "" || millis() > qrExpiresAt) {
      if (!requestPairing(forceReset)) { delay(3000); return; }
      forceReset = false;
    }
    if (millis() - lastPoll > 2000) {
      lastPoll = millis();
      JsonDocument doc;
      if (api("GET", "/devices/pairing/" + pairToken, "", doc) == 200) {
        String st = doc["data"]["status"] | "";
        if (st == "claimed") {
          state = IN_USE;
          lastMsg = "Scan items";
          tagLatched = false;
          showMessage("Welcome", String(doc["data"]["userName"] | "Shopper"));
          beepOk();
          delay(1500);
          refreshInUse();
        } else if (st == "expired") {
          pairToken = "";
        }
      }
    }
  } else {  // IN_USE
    if (b2) refreshInUse();
    if (millis() - lastState > 4000) { lastState = millis(); refreshInUse(); }

    String tag;
    if (readTag(tag)) {
      lastSeenAt = millis();
      // Act once per tag placement: a card resting on the reader must not toggle the item again.
      if (!tagLatched || tag != lastUid) {
        tagLatched = true;
        lastUid = tag;
        handleScan(tag);
        lastSeenAt = millis();
      }
    } else if (tagLatched && millis() - lastSeenAt > 700) {
      tagLatched = false;                        // tag left the field; ready for the next one
    }
  }
  delay(20);
}
