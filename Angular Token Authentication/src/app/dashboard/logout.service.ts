import { Injectable } from "@angular/core";
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({

providedIn:"root"

})

export class logoutService{

    constructor (public http:HttpClient) {}
        public logout():Observable<any>
        {
            return this.http.get("http://localhost:8080/logout");
        }
    


}