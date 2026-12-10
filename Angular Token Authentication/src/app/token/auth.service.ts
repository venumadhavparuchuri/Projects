//HttpEvent with observable it is used to handle the exceptions

import { Injectable } from "@angular/core";
import { Observable } from 'rxjs';
import{HttpRequest,HttpHandler,HttpEvent} from "@angular/common/http"; 
import { tokenservice } from './token.service';
@Injectable({

    providedIn:"root"
})

export class authService{

   constructor(public service:tokenservice)
   {}

    intercept(req:HttpRequest<any>,hander:HttpHandler):Observable<HttpEvent<any>>{

        if(req.url=="http://localhost:8080/login")
        {
            return hander.handle(req);         // skip adding the header to login
        }

        else
        {
            const req1 = req.clone({

                setHeaders:{
                    token:this.service.getToken()
                }

            }); //we dont want to change the orginal req

            return hander.handle(req1);
            
        }


    }
}