# Business Manager: run on your computer

You need: Node 20 or newer, and (only for the backend) PostgreSQL 14 or newer.

## 1. Frontend (the app screens)
```
cd frontend
npm install
npm run dev
```
Open the address it prints (usually http://localhost:5173). To see it as a phone, press F12 in Chrome and click the phone icon.
First run: Welcome → Login → Shop setup → Home. Any number and any 6 digits work for now, because the screens are not connected to the backend yet.

## 2. Backend (API and database)
```
cd backend
cp .env.example .env          # edit DATABASE_URL and JWT_SECRET
createdb business_manager     # or create it in pgAdmin
npm install
npm run migrate               # creates the 22 tables
npm run seed                  # demo shop "Sharma Garments", login 9999900001
npm run dev                   # http://localhost:4000
npm test                      # optional: needs a business_manager_test database
```
In development the OTP is returned in the login response as `devCode`.

## 3. Android / iPhone app
```
cd frontend
npm run android     # needs Android Studio
npm run ios         # needs a Mac with Xcode
```
The Capacitor tools need Node 24 or newer.
