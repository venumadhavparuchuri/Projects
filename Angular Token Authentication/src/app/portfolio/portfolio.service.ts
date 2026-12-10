import { Injectable } from "@angular/core";
import { HttpClientModule, HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({

    providedIn:"root"
})

export class portfolioService{
constructor(public service:HttpClient){}
public getData():Observable<any>
{
return this.service.get( "http://localhost:8080/portfolio "  )
}
}