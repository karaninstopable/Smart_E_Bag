# 🛠️ Smart E-Bag — IoT Hardware Connection Guide

This guide explains how to connect physical RFID hardware (ESP32 / ESP8266 / Arduino + RC522 RFID Reader) to your Smart E-Bag backend for live physical item scanning.

---

## 🔌 1. Hardware Required
1. **Microcontroller:** ESP32 or ESP8266 (NodeMCU) — with built-in Wi-Fi
2. **RFID Module:** MFRC522 (13.56 MHz RFID Reader)
3. **RFID Tags / Cards:** 13.56 MHz RFID Tags or Cards
4. **Jumper Wires & Breadboard**

---

## 📌 2. Pin Connections (ESP32 to MFRC522)

| MFRC522 Pin | ESP32 Pin | NodeMCU (ESP8266) Pin |
| :--- | :--- | :--- |
| **VCC** | 3.3V | 3.3V |
| **RST** | GPIO 27 (was 22; 22 is now OLED SCL) | D0 (GPIO 16) |
| **GND** | GND | GND |
| **MISO** | D19 (GPIO 19) | D6 (GPIO 12) |
| **MOSI** | D23 (GPIO 23) | D7 (GPIO 13) |
| **SCK** | D18 (GPIO 18) | D5 (GPIO 14) |
| **SDA (SS)** | D5 (GPIO 5) | D8 (GPIO 15) |

---

## 💻 3. ESP32 Arduino C++ Code

Flash the code below using Arduino IDE. Replace `YOUR_WIFI_SSID`, `YOUR_WIFI_PASSWORD`, and `YOUR_LAPTOP_IP` (e.g. `192.168.1.50`).

```cpp
#include <WiFi.h>
#include <HTTPClient.h>
#include <SPI.h>
#include <MFRC522.h>

// Wi-Fi Configuration
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";

// Backend API URL (Replace with your laptop local IP address)
const char* serverUrl = "http://192.168.1.50:5000/api/rfid/scan";
const char* deviceId = "BAG-101";                 // printed on the unit
const char* deviceSecret = "PASTE_DEVICE_SECRET";  // from: node src/scripts/createDevice.js BAG-101

// RFID Pins
#define SS_PIN  5
#define RST_PIN 27

MFRC522 rfid(SS_PIN, RST_PIN);

void setup() {
  Serial.begin(115200);
  SPI.begin();
  rfid.PCD_Init();

  Serial.println("\nConnecting to Wi-Fi...");
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWi-Fi Connected!");
  Serial.print("Smart Bag IP Address: ");
  Serial.println(WiFi.localIP());
  Serial.println("Smart E-Bag RFID Hardware Ready!");
}

void loop() {
  // Look for new RFID card/tag
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) {
    delay(50);
    return;
  }

  // Convert UID bytes to Hex String
  String rfidTag = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    rfidTag += String(rfid.uid.uidByte[i] < 0x10 ? "0" : "");
    rfidTag += String(rfid.uid.uidByte[i], HEX);
  }
  rfidTag.toUpperCase();

  Serial.print("RFID Tag Scanned: ");
  Serial.println(rfidTag);

  // Send HTTP POST request to Smart E-Bag Backend
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(serverUrl);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("x-device-id", deviceId);          // device authentication
    http.addHeader("x-device-secret", deviceSecret);

    // The bag is identified by the device headers, so only the tag is sent.
    String jsonPayload = "{\"rfidTag\":\"" + rfidTag + "\"}";
    
    int httpResponseCode = http.POST(jsonPayload);

    if (httpResponseCode > 0) {
      String response = http.getString();
      Serial.println("Backend Response Code: " + String(httpResponseCode));
      Serial.println("Response: " + response);
    } else {
      Serial.println("Error sending POST request: " + String(httpResponseCode));
    }
    http.end();
  }

  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
  delay(1500); // Debounce delay
}
```

---

## 📡 4. Map Scanned RFID Hardware Tag in MongoDB

When your physical RFID card is swiped, copy its hexadecimal Tag ID from the Arduino Serial Monitor (e.g. `TAG-HEADPHONES-001` or `A1B2C3D4`) and update the corresponding Product document's `rfidTags` array in MongoDB!


---

## 5. Device Authentication & QR Login (hardware contract)

Every request from the bag must carry `x-device-id` and `x-device-secret`. Register a bag once
(the secret is shown only once and stored hashed):

```bash
cd backend && node src/scripts/createDevice.js BAG-101
```

**Session QR login flow the firmware must implement:**
1. `POST /api/devices/pairing` (device headers, body `{}`) -> returns `{ token, qrUrl, expiresInSec: 120 }`.
   Add `{"force": true}` only for a physical "reset bag" button (ends any active session).
2. Render `qrUrl` as a QR code on the OLED (e.g. a `qrcode` library + SSD1306). Re-request a new one
   before `expiresInSec` elapses (the simulator refreshes about 5 s early).
3. Poll `GET /api/devices/pairing/<token>` every ~2 s until `status` is `claimed`
   (`userName` is returned for a "Welcome" screen). `expired` -> request a new QR.
4. After pairing, each tag read: `POST /api/rfid/scan` with `{ "rfidTag": "..." }`.
   The response `data.totals` gives `{ subtotal, tax, grandTotal, balance }` for the OLED.
   HTTP `402` means the wallet cannot cover the item (show the message on the OLED).

Try all of this without hardware at `http://localhost:5173/device-sim`.

### 5.1 Session end: log the shopper off the device (Oct 4, 2026)
A bag is **never** tied to a shopper forever. The session ends on any of: checkout (`checkout_complete`), exit gate with an empty bag (`exit_empty`), the shopper tapping *Log off* on an empty bag (`shopper_logout`), 30 minutes idle (`idle_timeout`), or a hard reset with `force:true` (`bag_reset`). On every end the server sets the bag `idle` and expires any pending QR.

**Device behaviour required:**
1. Socket.io event **`session_ended`** (room `session:<sessionId>`, same room as `cart_update`) with `{ deviceId, sessionId, reason, status, orderNumber?, totalAmount? }`.
2. On it: clear the shopper's name/balance/cart from the OLED, show "Thank you / Logged out" for ~4 s, then call `POST /api/devices/pairing` and draw the **new QR** for the next shopper.
3. Devices that cannot keep a socket open (or after a reboot) call **`GET /api/devices/state`** (device headers). Response `data`: `{ state: 'idle' }` -> show a QR; `{ state: 'in-use', session: { userName, itemCount, subtotal, balance } }` -> show the shopper screen. Poll every 3-5 s.
4. After the session ends, `POST /api/rfid/scan` returns **404** until the next shopper pairs; the firmware must ignore tag reads while idle.

## 6. OLED QR firmware (Oct 24, 2026) - ESP32 DevKit V1 + OLED + HW-147 (PN532)

Sketch: `firmware/smart_ebag_bag/smart_ebag_bag.ino`. The OLED and the HW-147 (PN532 NFC/RFID, set to I2C mode) share one I2C bus. It draws the login QR, polls for the phone scan, shows cart totals, posts tag reads, and shows a new QR when the session ends. Holding the push button 2 s resets the bag (new QR).

| Part | Pin | ESP32 |
| :--- | :--- | :--- |
| OLED | VCC / GND | 3V3 / GND |
| OLED | SDA / SCL | GPIO21 / GPIO22 |
| HW-147 | VCC / GND | 3V3 / GND |
| HW-147 | SDA / SCL | GPIO21 / GPIO22 (same pins as OLED) |
| Push button | leg 1 / leg 2 | GPIO32 / GND |
| Battery 3.7V -> TP4056 -> MT3608 | OUT+ / OUT- | ESP32 VIN(5V) / GND |

**Full board (Dec 24, 2026 update)** - the built unit also has a buzzer, an LED, a second button, a slide power switch, a TP4056 (HW-373) charger and an MT3608 (HW-045) boost converter:

| Part | Pin | ESP32 |
| :--- | :--- | :--- |
| Buzzer (active) | + / - | GPIO25 / GND (`BUZZER_PIN`, set `BUZZER_ACTIVE 0` for a passive one) |
| LED | via resistor | GPIO26 / GND (`LED_PIN`) |
| Button 2 | leg 1 / leg 2 | GPIO33 / GND (`BUTTON2_PIN`) |
| Power path | LiPo -> TP4056 B+/B- ; TP4056 OUT -> slide switch -> MT3608 VIN ; MT3608 VOUT -> ESP32 VIN | set MT3608 to **5.0 V with a multimeter before connecting the ESP32** |

These pin numbers are defaults in the sketch; change the `#define`s to match your perfboard wiring.

Behaviour: LED blinks on the QR screen and is steady while shopping. Buzzer: 1 short beep = item added, 2 = removed, long low beep = error/low balance/unknown tag. A tag resting on the reader no longer toggles repeatedly (it must leave the field first). **Button 2 on the QR screen = TAG READER mode**: shows each tag's UID on the OLED and Serial so you can type it into a product's RFID field (the UID must equal an entry in `Product.rfidTags`, upper-case hex). HW-147 DIP switch must be set to I2C (see the table printed on the board).

**Wiring test first**: flash `firmware/hardware_test/hardware_test.ino` (no Wi-Fi or backend needed). Serial Monitor at 115200 shows the I2C scan (expect 0x3C OLED and 0x24 PN532), blinks the LED, beeps, reports both buttons and prints every tag UID. Only when everything passes, flash `firmware/smart_ebag_bag/smart_ebag_bag.ino`.

**Mapping real tags to products**: read the UID in TAG READER mode, then run `node backend/src/scripts/setProductTag.js "Ball Pen" 04A1B2C3 --replace` (several UIDs allowed, one per physical item). One tap adds the item, a second tap (after lifting the tag away) removes it - the toggle is done by the backend (`processRfidScan`), the firmware only sends the UID.

Arduino libraries: Adafruit SSD1306, Adafruit GFX, Adafruit PN532, Adafruit BusIO, QRCode (Richard Moore), ArduinoJson v7. The sketch can be flashed from any laptop (USB only); at runtime the ESP32 only needs Wi-Fi access to the laptop running the backend (`API_BASE`).
