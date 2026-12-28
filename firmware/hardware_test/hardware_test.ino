// Smart E-Bag - hardware wiring test (no Wi-Fi, no backend needed).
// Flash this FIRST. Open Serial Monitor at 115200 baud.
// It checks: I2C devices, OLED, PN532 tag reader, LED, buzzer, both buttons.
// Libraries: Adafruit SSD1306, Adafruit GFX, Adafruit PN532, Adafruit BusIO.
// Keep the pin numbers identical to smart_ebag_bag.ino.

#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Adafruit_PN532.h>

#define I2C_SDA       21
#define I2C_SCL       22
#define BUTTON_PIN    32
#define BUTTON2_PIN   33
#define LED_PIN       26
#define BUZZER_PIN    25
#define BUZZER_ACTIVE 1
#define OLED_ADDR     0x3C

Adafruit_SSD1306 oled(128, 64, &Wire, -1);
Adafruit_PN532 nfc(-1, -1, &Wire);

bool oledOk = false, nfcOk = false;
String line1 = "", line2 = "", line3 = "";

void beep(int ms) {
#if BUZZER_ACTIVE
  digitalWrite(BUZZER_PIN, HIGH); delay(ms); digitalWrite(BUZZER_PIN, LOW);
#else
  tone(BUZZER_PIN, 2500, ms); delay(ms); noTone(BUZZER_PIN);
#endif
}

void draw() {
  if (!oledOk) return;
  oled.clearDisplay();
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextSize(1);
  oled.setCursor(0, 0);  oled.print("HARDWARE TEST");
  oled.setCursor(0, 16); oled.print(line1);
  oled.setCursor(0, 30); oled.print(line2);
  oled.setCursor(0, 44); oled.print(line3);
  oled.display();
}

void setup() {
  Serial.begin(115200);
  delay(500);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(BUTTON2_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  Wire.begin(I2C_SDA, I2C_SCL);

  Serial.println("\n--- I2C scan ---");
  int found = 0;
  for (uint8_t a = 1; a < 127; a++) {
    Wire.beginTransmission(a);
    if (Wire.endTransmission() == 0) {
      Serial.printf("I2C device at 0x%02X%s\n", a,
                    a == 0x3C || a == 0x3D ? "  (OLED)" : a == 0x24 ? "  (PN532)" : "");
      found++;
    }
  }
  Serial.printf("%d device(s) found. Expect 0x3C (OLED) and 0x24 (PN532).\n", found);

  oledOk = oled.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR);
  Serial.println(oledOk ? "OLED: OK" : "OLED: NOT FOUND (try address 0x3D, check SDA/SCL/power)");

  nfc.begin();
  nfcOk = nfc.getFirmwareVersion() != 0;
  Serial.println(nfcOk ? "PN532: OK" : "PN532: NOT FOUND (set HW-147 DIP switch to I2C, check SDA/SCL)");
  if (nfcOk) nfc.SAMConfig();

  line1 = String("OLED ok, PN532 ") + (nfcOk ? "ok" : "FAIL");
  draw();

  Serial.println("LED on + buzzer beep now...");
  digitalWrite(LED_PIN, HIGH);
  beep(200);
  delay(300);
  digitalWrite(LED_PIN, LOW);
  Serial.println("Press button 1 and button 2; tap an RFID tag.");
}

void loop() {
  static bool b1 = false, b2 = false;
  bool n1 = digitalRead(BUTTON_PIN) == LOW;
  bool n2 = digitalRead(BUTTON2_PIN) == LOW;
  if (n1 != b1) { b1 = n1; Serial.println(b1 ? "Button 1 pressed" : "Button 1 released"); if (b1) beep(60); }
  if (n2 != b2) { b2 = n2; Serial.println(b2 ? "Button 2 pressed" : "Button 2 released"); if (b2) beep(60); }
  line2 = String("B1:") + (b1 ? "DOWN" : "up") + "  B2:" + (b2 ? "DOWN" : "up");

  if (nfcOk) {
    uint8_t uid[7];
    uint8_t len = 0;
    if (nfc.readPassiveTargetID(PN532_MIFARE_ISO14443A, uid, &len, 100) && len > 0) {
      String tag = "";
      for (uint8_t i = 0; i < len; i++) { if (uid[i] < 0x10) tag += "0"; tag += String(uid[i], HEX); }
      tag.toUpperCase();
      line3 = "Tag " + tag;
      Serial.println("TAG UID: " + tag);
      digitalWrite(LED_PIN, HIGH);
      beep(80);
      delay(400);
      digitalWrite(LED_PIN, LOW);
    }
  } else {
    line3 = "No tag reader";
  }
  draw();
  delay(30);
}
