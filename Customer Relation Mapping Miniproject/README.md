# Customer Relationship Management (CRM)

A CRUD web application for managing customers, built with Spring MVC and Hibernate in a classic layered architecture.

**Stack:** Java · Spring MVC 5 · Hibernate 5 · MySQL · JSP · Tomcat

## Features

- List all customers, sorted by last name
- Add a new customer and update existing ones with a shared form
- Delete customers
- Search customers by name

## Architecture

```
CRM/src/com/crm/
  controller/   CustomerController: /customer/list, /showFormForAdd, /showFormForUpdate, /saveCustomer, /delete, /search
  service/      CustomerService, the transactional business layer
  dao/          CustomerDAO, Hibernate data access through the SessionFactory
  entity/       Customer JPA entity
  testdb/       servlet to test the database connection
CRM/WebContent/WEB-INF/
  spring-mvc-crud-demo-servlet.xml   Spring configuration (data source, Hibernate, transactions)
  view/                              JSP pages
```

## Run locally

Requirements: Java 8+, MySQL and Apache Tomcat 9.

1. Create a MySQL database named `web_customer_tracker` with a `customer` table (`id`, `first_name`, `last_name`, `email`).
2. Update the database username and password in `WebContent/WEB-INF/spring-mvc-crud-demo-servlet.xml`.
3. Import the `CRM` folder into Eclipse as an existing project. The required libraries are in `WebContent/WEB-INF/lib`.
4. Run it on Tomcat and open http://localhost:8080/CRM/customer/list.
