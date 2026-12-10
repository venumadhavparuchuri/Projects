import {NgModule} from "@angular/core"
import {contactComponent} from './contact.component';
import {CommonModule} from "@angular/common";
import {HttpClientModule} from '@angular/common/http';
import {TokenModule} from '../token/token.module'; 
import { contactService } from './contact.service';
import {RouterModule} from '@angular/router'
@NgModule
({
    declarations:[contactComponent],
    
    imports:[CommonModule,//In order to recognize child component
            HttpClientModule,  
            TokenModule ,
            RouterModule.forChild([{path:"",component:contactComponent}])],

    providers:[contactService]  ,
    exports:[contactComponent]      
})

export class ContactModule{}
