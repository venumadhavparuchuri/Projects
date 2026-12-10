//it is used to perform the authentication

let obj = require("./token");

let auth = (req,res,next)=>{
    let allHeaders = req.headers;
    let c_token = allHeaders.token;
    if(c_token == obj.token ){
        next(); 
    }else{
        res.send("UnAuthorized User");
    }
};

module.exports = auth;