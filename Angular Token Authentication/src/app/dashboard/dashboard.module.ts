import { NgModule } from "@angular/core";
import { dashboardComponent } from './dashboard.component';
import { CommonModule } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';
import { TokenModule } from '../token/token.module';
import { RouterModule } from '@angular/router';
import { logoutService } from './logout.service';

@NgModule({
declarations:[dashboardComponent],
imports:[CommonModule,HttpClientModule,TokenModule,
RouterModule.forChild([{path:"",component:dashboardComponent,
children:[{path:"about",loadChildren:()=>import("../about/about.module").then(obj=>obj.AboutModule)},
         {path:"contact",loadChildren:()=>import("../contact/contact.module").then(obj=>obj.ContactModule)},
         {path:"portfolio",loadChildren:()=>import("../portfolio/portfolio.module").then(obj=>obj.PortfolioModule)}]
}])],

providers:[logoutService],
exports:[dashboardComponent]



})
export class DashboardModule{}