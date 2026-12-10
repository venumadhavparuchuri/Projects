# ChatBox

A real-time chat application with chat rooms. Users pick a name and a room, then exchange messages instantly with everyone in that room.

**Stack:** React · Socket.io · Node.js · Express

## Features

- Join any room by name; rooms are created on the fly
- Messages delivered instantly over WebSockets (Socket.io)
- Join and leave notifications
- Live list of who is currently in the room
- Message list scrolls automatically to the newest message

## Project structure

```
client/   React app (Join screen, Chat screen, message list, input, room info)
server/   Express + Socket.io server that tracks users per room
```

## Run locally

```bash
# 1. Server (http://localhost:5000)
cd server
npm install
npm start

# 2. Client (http://localhost:3000)
cd client
npm install
npm start
```

The client connects to `http://localhost:5000` by default. To use a deployed server, set `REACT_APP_SERVER_URL` before starting the client.
