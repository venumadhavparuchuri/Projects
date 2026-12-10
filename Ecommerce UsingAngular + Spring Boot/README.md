# E-commerce Store (Angular + Spring Boot)

A full-stack online store. The Angular front end lets shoppers browse products by category, search, view details, manage a cart and check out. The Spring Boot back end exposes the catalogue as a REST API backed by MySQL.

**Stack:** Angular · TypeScript · Bootstrap · Spring Boot 2 · Spring Data JPA · Spring Data REST · MySQL · Lombok

## Features

- Product catalogue with categories (books, coffee mugs, mouse pads, luggage tags)
- Category menu, keyword search and pagination
- Grid and table views of products
- Product details page
- Shopping cart with live item count and totals
- Checkout form with country and state drop-downs

## Project structure

```
Angular Code/src/app/
  components/   product list, details, search, category menu, cart status, cart details, checkout
  services/     product, cart and form services
  common/       product, category, cart item, country and state models
SpringBoot Code/spring-boot-ecommerce/
  Spring Boot app exposing JPA entities through Spring Data REST
```

## Run locally

**Back end** (Java 8+, Maven, MySQL)

1. Create a MySQL database named `full-stack-ecommerce` and load the product data.
2. Update the username and password in `src/main/resources/application.properties`.
3. Start the API:

```bash
cd "SpringBoot Code/spring-boot-ecommerce"
./mvnw spring-boot:run
```

**Front end**

Only the Angular `src/` folder was saved for this project. Create a new workspace with the Angular CLI, copy `src/` into it, install Bootstrap, and run `ng serve`. The API URL is set in `src/environments/environment.ts`.
