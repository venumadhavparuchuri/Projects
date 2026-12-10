import { Component } from "@angular/core";
import { logoutService } from './logout.service';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

@Component({

    selector:"dashboard",
    templateUrl:"./dashboard.component.html"

})

export class dashboardComponent
{

constructor(public service:logoutService,public router:Router){}//router class is used to navigate from one component to another component

public signOff()
{
    this.service.logout().subscribe((posRes)=>{

        if(posRes.logout==="success")
        {
            window.localStorage.removeItem("login_details")
            this.router.navigate(["/"])
        }
        else{
            alert("Log out Fail")
        }

    },(errRes:HttpErrorResponse)=>{console.log(errRes)})
}
}
