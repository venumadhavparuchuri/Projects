# Grocery Shopping Cart

The starting point of a grocery store web application built with Spring MVC: a home page plus screens for adding product categories, adding products and viewing products.

**Stack:** Java · Spring MVC 4 · JSP · JSTL · Maven

## What's included

- Spring MVC setup with `DispatcherServlet` and a view resolver (`dispatcher-servlet.xml`)
- `HomeController` with routes for the home page, the add-category page, the add-product page and category form submission
- JSP views with a shared header and footer
- Product images

Category form submissions are received by the controller; saving data to a database was not implemented in this version.

## Run locally

Requirements: Java 8, Maven and Tomcat.

```bash
cd SpringMVCDemo1
mvn clean package
```

Deploy `target/SpringMVCDemo1.war` to Tomcat, or run the project from Eclipse with a Tomcat server.
