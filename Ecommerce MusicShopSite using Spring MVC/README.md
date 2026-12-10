# eMusicStore

An online music store built with Spring MVC. Customers can browse instruments and records, register, manage a shopping cart and go through a multi-step checkout. Administrators manage the product inventory and customers.

**Stack:** Java · Spring MVC 4 · Spring Security · Spring Web Flow · Hibernate · H2 · JSP · AngularJS (cart) · Bootstrap

## Features

**Customers**
- Product list and product detail pages
- Registration and login with Spring Security
- Shopping cart backed by a small REST API (`CartResources`) and AngularJS on the cart page
- Checkout flow built with **Spring Web Flow**: customer info → shipping address → order confirmation → thank-you page, with cancel and invalid-cart handling

**Administrators**
- Admin area protected by role-based access
- Product inventory: add, edit and delete products, including image upload
- Customer management

## Architecture

```
controller/   web and REST controllers, plus admin controllers
service/      business logic (cart, orders, customers, products)
dao/          Hibernate data access
model/        JPA entities: Product, Customer, Cart, CartItem, CustomerOrder, addresses, users
webapp/WEB-INF/views   JSP pages
webapp/WEB-INF/flows   Spring Web Flow checkout definition and pages
```

## Run locally

Requirements: Java 8, Maven, Tomcat 8, and an H2 server (`jdbc:h2:tcp://localhost/~/test`).

```bash
mvn clean package
```

Deploy the generated WAR file to Tomcat, or run the project from IntelliJ IDEA or Eclipse with a Tomcat run configuration. Database settings are in `src/main/webapp/WEB-INF/applicationContext.xml`.
