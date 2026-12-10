import { Component } from "@angular/core";
import { contactService } from './contact.service';
import { HttpErrorResponse } from '@angular/common/http';

@Component({

    selector:"contact",
    templateUrl:"./contact.component.html"

})

export class contactComponent
{
public result:any;
constructor(public service: contactService){}
ngOnInit()
{
    this.service.getData().subscribe((posRes)=>{this.result=posRes},
    (errRes:HttpErrorResponse)=>{console.log(errRes)})
}


}