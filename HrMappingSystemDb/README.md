# HR Skill Mapping System

A web application for mapping employee skills to open positions. Employees register, maintain their profile and submit their skill set and the position they want to apply for. HR staff sign in to review the submissions and update each application's status.

**Stack:** Java · JSP · JDBC · H2 · Tomcat

## Features

- Employee registration and login
- Employee home page and profile
- Skill set form: current position, position applied for, batches and students handled, courses handled, comments
- HR login with a view of all skill set submissions
- HR can update the status of each submission

## Project structure

```
WebContent/
  index.jsp                         landing page
  employeeregpage.jsp, empregaction.jsp       employee registration
  employeelogin.jsp, emploginaction.jsp       employee login
  employeehomepage.jsp, myprofile.jsp         employee area
  skillset.jsp, SkillSetReg.jsp, skillsetregaction.jsp   skill set submission
  hrlogin.jsp, hrloginaction.jsp              HR login
  updatehrskill.jsp, updateaction.jsp         HR review and status updates
  SqlQueryforProject                          table definitions
```

## Run locally

Requirements: Java, Apache Tomcat and an H2 database server.

1. Start H2 in server mode and create the tables from `WebContent/SqlQueryforProject` in the `~/otj2ee` database.
2. Import the project into Eclipse as a Dynamic Web Project (the H2 driver is in `WebContent/WEB-INF/lib`).
3. Run it on Tomcat and open `index.jsp`.

## Note

This is an early project that puts SQL queries directly in JSP pages, built with string concatenation. A production version would move data access into Java classes and use `PreparedStatement` to prevent SQL injection.
