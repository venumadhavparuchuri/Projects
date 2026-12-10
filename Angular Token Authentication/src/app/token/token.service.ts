import {Injectable} from "@angular/core"

@Injectable({

    providedIn:"root"
})

export class tokenservice{

    public getToken():string{

    let str=  window.localStorage.getItem("login_details");//accesing the local storage and reading the token from local storage

    let obj = JSON.parse(str) //converting the string to object

    return obj.token;

    }


}