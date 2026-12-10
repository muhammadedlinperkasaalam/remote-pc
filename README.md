# remote-pc

## 1. Kebutuhan Software & Persiapan

Silakan unduh dan instal software berikut jika belum ada di komputer/server Anda:

- **Git** (untuk clone repositori): https://git-scm.com/
- **XAMPP** (Untuk menjalankan PHP & Apache): https://www.apachefriends.org/
- **Visual Studio Code** (Code Editor): https://code.visualstudio.com/

# Cara Download:

1. Buka Terminal (Command Prompt / PowerShell / Terminal di VS Code) dan arahkan ke folder
```cmd
cd /
```
2. clone repositori dengan perintah cmd di bawah ini
```cmd
https://github.com/muhammadedlinperkasaalam/kasir.git
```

# Cara Install:
# Bagian Server
1. Buka Folder Dashboard ini untuk server di C:/remote-pc/dahsboard (tergantung di mana kamu download projectnya)
2. buat file dengan cara klik kanan -> new -> Text Document, buat namanya install.bat, isi dengan :
```cmd
npm install
```
3. buat file baru lagi dengan cara klik kanan -> new -> Text Document, buat namanya start.bat, isi dengan :
```cmd
set DASH_PASSWORD=isi dengan password kamu
set PC_MAC=AA:BB:CC:DD:EE:FF
set PC_BROADCAST=192.168.1.255
set AGENT_URL=http://192.168.1.10:3000
set AGENT_TOKEN=token-rahasia-panjang
node server.js
```
4. klik 2x install untuk install pertama kali, setelahnya gak perlu di pake lagi, klik 2x di start untuk mengaktifkan server buka ini setiap kali mau pakai

# Bagian Klient
1. Copy folder agent di C:/remote-pc/agent (tergantung di mana kamu download projectnya) ke komputer yang mau kamu remote
2. sama dengan yang tadi buat file di dalam folder agent dengan cara klik kanan -> new -> Text Document, buat namanya install.bat, isi dengan :
```cmd
npm install
```
3. buat file baru lagi dengan cara klik kanan -> new -> Text Document, buat namanya start.bat, isi dengan :
```cmd
set PORT=3000
set AGENT_TOKEN=addinta2013
node server.js
```
4. klik 2x install untuk install pertama kali, setelahnya gak perlu di pake lagi, klik 2x di start untuk mengaktifkan server buka ini setiap kali mau pakai