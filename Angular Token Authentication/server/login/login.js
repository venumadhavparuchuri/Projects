//we will make module
//it will receives the data from client and compares with mongodb database
//it will create token based on successful authentication
//it will save the token into "token.js" file

let mongodb = require("mongodb");

let createToken = require("../config/generateToken");

let obj = require("../config/token");

let nareshIT = mongodb.MongoClient;

let login = require("express").Router().post("/",(req,res)=>{
    nareshIT.connect("mongodb://localhost:27017/miniproject",(err,db)=>{
        if(err) throw err;
        else{
            db.collection("login_details").find({"uname":req.body.uname,
                                                 "upwd":req.body.upwd})
              .toArray((err,array)=>{
                 if(array.length>0){
                    let token = createToken({
                                                "uname":req.body.uname,
                                                "upwd":req.body.upwd
                    },"hr@nareshit.in");
                    obj.token = token;
                    res.send({"login":"success","token":token});
                 }else{
                     res.send({"login":"fail"});
                 }
            });
        }
    });
});

module.exports = login;

