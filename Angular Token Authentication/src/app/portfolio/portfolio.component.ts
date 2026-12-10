import { Component } from "@angular/core";
import { portfolioService } from './portfolio.service';
import { HttpErrorResponse } from '@angular/common/http';

@Component({

    selector:"portfolio",
    templateUrl:"./portfolio.component.html"

})

export class portfolioComponent
{
public result:any;
constructor(public service: portfolioService){}
ngOnInit()
{
    this.service.getData().subscribe((posRes)=>{this.result=posRes},
    (errRes:HttpErrorResponse)=>{console.log(errRes)})
}


}