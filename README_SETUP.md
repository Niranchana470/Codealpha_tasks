# Setup (Windows)

This project includes `setup.bat` to automate dependency install + rebuilding `better-sqlite3` + starting the server.

## Run
1. Open **Command Prompt** or **PowerShell** in this folder (or just run directly):
   - `setup.bat`

2. After it finishes, open:
   - `http://localhost:3000`

3. If port 3000 is already in use, start on another port:
   - `set PORT=3001 && node server.js`

## If it fails
`better-sqlite3` requires the Windows C++ toolchain.
Install **Build Tools for Visual Studio** → **Desktop development with C++** → restart PC → rerun `setup.bat`.

## Manual verification (optional)
- `node -e "const Database=require('better-sqlite3'); const db=new Database(':memory:'); db.exec('create table t(x)'); console.log('better-sqlite3 OK');"`

