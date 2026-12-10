# Receipt Generator

A React app for creating invoices and receipts in the browser and downloading them as PDF.

**Stack:** React · React Bootstrap · jsPDF · html2canvas

## Features

- Bill-to and bill-from details (name, email, address)
- Add, edit and remove line items with quantity and price
- Automatic subtotal, tax, discount and total calculation
- Currency selection
- Preview the finished invoice in a modal
- Download the invoice as a PDF

## Run locally

```bash
npm install
npm start
```

Then open http://localhost:3000.

## How the PDF works

The invoice preview is rendered to a canvas with `html2canvas`, and the image is placed into an A4 page with `jsPDF`, so the PDF looks exactly like the on-screen preview.
