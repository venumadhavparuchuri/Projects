import { Component } from '@angular/core';
import { loginService } from './login.service';
import {Router} from "@angular/router"
import { HttpErrorResponse } from '@angular/common/http';

@Component({
selector:"login",
templateUrl:"./login.component.html"

})

export class loginComponent{

    public uname:any;
    public upwd:any;

    constructor(public service:loginService,
                public router:Router) {}
public login(data:any)
{
this.service.authenticate(data).subscribe((posRes)=>{

    if(posRes.login=="success")
    {
     window.localStorage.setItem("login_detils",JSON.stringify(posRes));
     this.router.navigate(["/dashboard"])
    }
    else{alert("Login fail")}

},(errRes:HttpErrorResponse)=>{console.log(errRes)})

}
}