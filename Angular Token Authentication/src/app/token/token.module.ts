import {NgModule} from "@angular/core" //to create the module
import { CommonModule } from '@angular/common';
import { HttpClientModule, HTTP_INTERCEPTORS } from '@angular/common/http';
import { tokenservice } from './token.service';
import { authService } from './auth.service';

@NgModule({
imports:[CommonModule,HttpClientModule],
providers:[tokenservice,{
provide:HTTP_INTERCEPTORS,
useClass:authService,
multi:true // If it is true we can create multiple service in future and can use interceptors

}] //we are not adding authservice because it is manipulating req so we use json objects, Interceptor concept is used


})
export class TokenModule{}