import { BrowserModule } from '@angular/platform-browser';
import { NgModule } from '@angular/core';

import { AppComponent } from './app.component';
import { RouterModule } from '@angular/router';

@NgModule({
  declarations: [
    AppComponent
  ],
  imports: [
    BrowserModule,RouterModule.forRoot([
      {path:"",loadChildren:()=>import("./login/login.module").then(obj=>obj.LoginModule)},
      {path:"dashboard",loadChildren:()=>import("./dashboard/dashboard.module").then(obj=>obj.DashboardModule)}])
  ],
  providers: [],
  bootstrap: [AppComponent]
})
export class AppModule { }
