# MVP Scope

## 1. MVP Objective

Deliver a secure, usable first release that enables a laundry tenant to:

- onboard the company;
- configure outlets and staff;
- manage customers and laundry services;
- create orders;
- move orders through a validated operational workflow;
- collect payments and track balances;
- view essential operational and financial reports.

The MVP should prove multi-tenancy, authorization, order integrity, and payment correctness before advanced ERP modules are implemented.

## 2. Included in MVP

### Authentication and Tenant Foundation

- login and logout;
- access and refresh token flow;
- password hashing;
- user status;
- tenant registration and profile;
- server-derived tenant context;
- basic roles and permissions;
- outlet assignments.

### Outlet and Employee Management

- tenant outlet CRUD;
- employee profile and account linkage;
- role assignments;
- outlet assignments;
- basic employee status.

### Customer and Service Management

- customer CRUD;
- contact and address management;
- service CRUD;
- price per kilogram or item;
- minimum weight;
- estimated processing time;
- availability;
- outlet-specific prices where configured.

### Order Management

- order creation;
- service lines;
- weight or quantity;
- discounts and additional charges;
- server-side totals;
- unique order number;
- invoice and printable receipt data;
- order detail and order list;
- customer order history.

### Laundry Operations

- configured base workflow;
- status transition validation;
- responsible employee and timestamps;
- operational notes;
- rejection and reprocessing;
- complete transition history.

### Payment Management

- cash and bank transfer payments;
- partial and multiple payments;
- outstanding balance;
- confirmed payment status;
- basic refunds;
- payment history;
- daily payment report.

### Dashboard and Reporting

- daily revenue;
- monthly revenue;
- total orders;
- average order value;
- outstanding balances;
- order status summary;
- outlet filter;
- date-range filter.

### UI

- responsive dashboard;
- sidebar navigation;
- reusable form, table, card, modal, loading, empty, and error components;
- confirmation dialogs for destructive actions;
- success and error feedback.

## 3. Deferred or Limited for Later Phases

The following are outside the MVP unless required for data integrity or contractual delivery:

- full inventory management;
- suppliers and purchase orders;
- goods receiving;
- supplier accounts;
- detailed accounting ledger;
- accounts receivable and payable automation;
- membership programs;
- loyalty and voucher workflows;
- customer segmentation automation;
- WhatsApp provider automation;
- QRIS provider integration;
- subscription payment gateway;
- public customer self-service;
- route and delivery optimization;
- attendance;
- advanced forecasting;
- payroll;
- export jobs;
- warehouse or inter-outlet transfers.

## 4. MVP Data Integrity Rules

- Tenant and outlet authorization is mandatory.
- Financial values use decimal types and decimal-safe calculations.
- Payments and outstanding balances are derived from confirmed payment records.
- Orders preserve service pricing snapshots.
- Order transitions are transactional and auditable.
- Invalid transitions and unauthorized mutations are rejected.
- Hard deletion is avoided for orders, payments, users, customers, and tenant records.

## 5. MVP Quality Gates

Before production approval:

- tenant isolation tests pass;
- outlet scope tests pass;
- role and permission tests pass;
- order calculation tests pass;
- invalid transition tests pass;
- partial and full payment tests pass;
- refund tests pass;
- database migrations apply cleanly;
- API integration tests pass;
- frontend smoke tests pass;
- no critical security findings remain.

## 6. MVP Exclusions

- no fake operational or financial data in production;
- no placeholder APIs presented as complete;
- no frontend-only authorization;
- no manual tenant ID selection in API clients;
- no floating-point money calculations;
- no unverified QRIS or WhatsApp implementation.

## 7. Recommended MVP Delivery Sequence

1. Business analysis documents and approval.
2. Architecture and database ERD.
3. Project foundation.
4. Authentication and tenant isolation.
5. Users, roles, and outlets.
6. Customers and services.
7. Orders.
8. Laundry operations.
9. Payments.
10. Basic reporting and UI completion.
11. MVP QA and production preparation.
