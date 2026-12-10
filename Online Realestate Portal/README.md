# Online Real Estate Portal

A back-office web application for a real estate company to manage plots, apartments, employees, sales and customer payments.

**Stack:** PHP · MySQL (mysqli) · JavaScript · jQuery · HTML/CSS

## Features

- Login and logout with sessions, plus password change
- User management: add and delete users
- Employee management: add employees and view employee details
- Plots: add, edit, list and sort plots
- Apartments: add, view and update apartment information
- Sales entries: record and modify sales
- Payments: record customer payments and view payment status
- Consolidated reports with sorting
- Multi-level navigation menu and client-side form validation

## Project structure

```
index.php, login.php, home.php     entry, login and dashboard
add*.php / process*.php            forms and the scripts that save them
list*.php / View*.php / edit*.php  listing, viewing and editing records
payNow.php, paymentEntry.php       payments
consolidatedSort.php               reports
config/conn.php                    database connection
includes/                          header, footer and menu
js/, css/, Images/                 scripts, styles and images
```

## Run locally

Requirements: PHP 7+ and MySQL, for example with XAMPP.

1. Copy this folder into your web server's document root (for XAMPP, `htdocs/`).
2. Create a MySQL database named `realtorspro` with the tables used by the pages.
3. Update the credentials in `config/conn.php`.
4. Open http://localhost/Online%20Realestate%20Portal/.

## Note

This is an early project that builds SQL queries by inserting request values directly into the SQL text. A production version should use prepared statements (`mysqli_prepare` or PDO) to prevent SQL injection.
