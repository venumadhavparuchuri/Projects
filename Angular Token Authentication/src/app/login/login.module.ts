import { NgModule } from "@angular/core";
import { loginComponent } from './login.component';
import { CommonModule } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';
import {FormsModule} from "@angular/forms"
import { Router, RouterModule } from '@angular/router';
import { loginService } from './login.service';

@NgModule({

    declarations:[loginComponent],
    imports:[CommonModule,HttpClientModule,FormsModule, RouterModule.forChild([{path:"",component:loginComponent}])],
    providers:[loginService],
    exports:[loginComponent] //to execute login component


})

export class LoginModule{}