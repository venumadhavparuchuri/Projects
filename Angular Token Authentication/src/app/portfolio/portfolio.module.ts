import {NgModule} from "@angular/core"
import {portfolioComponent} from './portfolio.component';
import {CommonModule} from "@angular/common";
import {HttpClientModule} from '@angular/common/http';
import {TokenModule} from '../token/token.module'; 
import { portfolioService } from './portfolio.service';
import {RouterModule} from '@angular/router'
@NgModule
({
    declarations:[portfolioComponent],
    
    imports:[CommonModule,//In order to recognize child component
            HttpClientModule,  
            TokenModule ,
            RouterModule.forChild([{path:"",component:portfolioComponent}])],

    providers:[portfolioService]  ,
    exports:[portfolioComponent]      
})

export class PortfolioModule{}
