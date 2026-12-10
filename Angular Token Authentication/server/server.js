//node engine starts the execution from "server.js" file
//this file is the main server file.
//this file used to collabrate the modules
let express = require("express");
let cors = require("cors");
let bodyparser = require("body-parser");
//create the "rest object" by using "express" module.
//"rest object" used to collabrate the modules.
let app = express();
//enable the ports communication
app.use(cors());
app.use(bodyparser.json());
app.use(bodyparser.urlencoded({extended:false}));


app.use("/login",require("./login/login"));
app.use("/about",require("./about/about"));
app.use("/contact",require("./contact/contact"));
app.use("/portfolio",require("./portfolio/portfolio"));
app.use("/logout",require("./logout/logout"));


app.listen(8080);
console.log("server listening the port no.8080");