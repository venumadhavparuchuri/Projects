# Spendwise: Expense Tracker (React Native)

A cross-platform expense tracker built with **React Native and Expo**. Log expenses and income in a few taps, set a monthly budget, and see where your money goes with charts. All data stays on the device and works offline.

**Stack:** React Native 0.88 · Expo SDK 58 · Expo Router · TypeScript · react-native-svg · AsyncStorage · Jest + React Native Testing Library

![Overview, new transaction, transactions list and dark mode](docs/screenshots.png)

## Features

- **Overview dashboard:** balance, income and spending for any month, with a month switcher
- **Budget tracking:** progress bar that turns amber at 80% and red when you go over, plus a month-end projection
- **Charts drawn with SVG:** a donut chart of spending by category and a daily spending bar chart with a dashed daily-budget line
- **Fast entry:** expense/income toggle, amount keypad, category grid, date stepper and an optional note
- **Transactions list:** grouped by day with daily totals, live search, and filters by type or category
- **Edit and delete** any transaction
- **Settings:** currency (USD, CAD, EUR, GBP, INR, AUD, JPY), monthly budget, CSV export, sample data and reset
- **Offline-first:** everything is saved on the device with AsyncStorage; nothing is sent to a server
- **Light and dark mode**, following the system setting
- Accessible labels on every control, haptic feedback on save, runs on **iOS, Android and the web**

## Try it

```bash
npm install
npx expo start
```

- **On your phone:** install the **Expo Go** app and scan the QR code shown in the terminal.
- **In the browser:** press `w`, or run `npm run web`.
- **Simulator:** press `i` for iOS or `a` for Android.

On first launch, tap **Load sample data** to fill the app with about three months of realistic transactions.

## Engineering notes

- **Money is stored in cents** (integers) to avoid floating-point rounding errors. `parseAmount` validates input such as `12`, `12.5`, `1,234.50` or `$9.99`.
- **Dates are stored as local `YYYY-MM-DD` strings**, so a purchase never moves to a different day when the time zone changes.
- **A smarter budget projection.** Fixed monthly costs such as rent and bills are counted once, and only day-to-day spending is extrapolated. Otherwise rent paid on the 1st would make every projection wildly high.
- **Readable charts with outliers.** The daily chart is scaled to typical days, and a bar for an unusually large day (like rent) is clipped and marked with a cap instead of flattening every other bar.
- **Safe CSV export.** Fields with commas, quotes or line breaks are quoted, and notes that start with `=`, `+`, `-` or `@` are escaped so spreadsheets don't run them as formulas.
- **Resilient storage.** Saved data is validated on load. Malformed records are dropped rather than crashing the app, and missing settings fall back to defaults.
- **State management** uses React Context with `useReducer`. The reducer is a pure function and is tested on its own, and every change is saved to storage automatically.

## Tests

```bash
npm test          # Jest: logic, reducer and screen tests
npm run typecheck # TypeScript
```

The suite covers money parsing and formatting, date edge cases (leap years, month and year boundaries), statistics, budget states, the projection, CSV escaping, storage validation and the reducer. It also includes screen tests that render the real Expo Router screens: one loads the sample data, and another fills in the form and checks that the expense is saved to storage.

## Project structure

```
app/                       screens (Expo Router, file-based routing)
  _layout.tsx              root stack + data provider
  (tabs)/index.tsx         overview dashboard
  (tabs)/transactions.tsx  searchable, grouped list
  (tabs)/settings.tsx      currency, budget, export
  transaction.tsx          add / edit modal
src/
  components/              charts (SVG) and shared UI
  data/                    types, categories, store (Context + reducer), storage, sample data
  lib/                     money, dates, statistics, CSV
  theme.ts                 light and dark palettes
__tests__/                 Jest tests
```

## Build for devices

Use [EAS Build](https://docs.expo.dev/build/introduction/) to create installable apps:

```bash
npx eas-cli build --platform android   # or ios
```

A static web version can be built with `npm run build:web` (output in `dist/`) and hosted on any static host.
