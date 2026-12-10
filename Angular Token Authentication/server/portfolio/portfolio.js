let auth = require("../config/auth");
let nareshIT = require("mongodb").MongoClient;
let portfolio = require("express").Router().get("/",[auth],(req,res)=>{
    nareshIT.connect("mongodb://localhost:27017/miniproject",(err,db)=>{
        if(err) throw err;
        else{
            db.collection("portfolio").find().toArray((err,array)=>{
                if(err) throw err;
                else{
                    res.send(array);
                }
            });
        }
    });
})
module.exports = portfolio;