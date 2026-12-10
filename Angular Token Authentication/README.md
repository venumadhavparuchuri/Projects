# Angular Token Authentication

An Angular single-page app with token-based login. After signing in, the user gets a JSON Web Token that the app sends with every request to access protected pages.

**Stack:** Angular · Node.js · Express · MongoDB · jwt-simple

## Features

- Login form that checks credentials against MongoDB
- Server issues a JWT on successful login
- Protected pages (Dashboard, About, Contact, Portfolio) that require a valid token
- Each feature lives in its own Angular module with its own service
- Logout clears the token on the server

## Project structure

```
src/app/
  login/       login form and service
  token/       token storage and auth service
  dashboard/   dashboard and logout
  about/ contact/ portfolio/   protected feature modules
server/
  server.js    Express app (port 8080)
  login/       checks credentials and issues the token
  config/      token helpers
  about/ contact/ portfolio/ logout/   protected routes
```

## Run locally

Requirements: Node.js, Angular CLI and MongoDB on `localhost:27017` with a `miniproject` database containing a `login_details` collection (`uname`, `upwd`).

```bash
# API
cd server
npm install express cors body-parser mongodb jwt-simple
node server.js

# Angular app: create a new Angular CLI workspace and copy src/ into it, then
ng serve
```

Only the application source was saved for this project, so the Angular workspace files (`package.json`, `angular.json`) need to be generated with the Angular CLI.
