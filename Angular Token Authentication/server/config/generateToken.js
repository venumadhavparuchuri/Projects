//it is used to generate the tokens by using jwt-simple module 
//converting readable data to unreadable data with custom password called as token


//import the module
//require() is the predefined function in nodejs, used to import the modules
let jwt = require("jwt-simple");

//create the function  (arrow function)
let createToken = (data,password)=>{
    return jwt.encode(data,password);
};

//export the function
module.exports = createToken;