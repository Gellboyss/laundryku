# User Roles and Permission Matrix

## 1. Role Model

The platform uses both roles and granular permissions.

- Roles provide convenient permission bundles.
- Permissions are checked in backend services and routes.
- Tenant membership determines tenant context.
- Outlet assignments determine outlet access.
- Frontend checks must not replace backend authorization.

The exact permission names should be finalized during architecture and implementation. The matrix below defines the initial MVP permission groups.

## 2. Global Roles

### Platform Super Administrator

The platform super administrator operates outside individual tenant business data:

- manage tenants
- manage subscription plans
- view platform-wide status
- assist with tenant administration where explicitly authorized
- suspend or restore tenant access

The role must not bypass tenant isolation accidentally.

## 3. Tenant Roles

### Tenant Owner

- all tenant permissions
- company profile and settings
- subscription management
- outlets
- users and roles
- reports

### Tenant Administrator

- company settings within tenant scope
- outlets
- users and role assignments
- services
- customers
- reports
- financial configuration

### Outlet Manager

- manage users assigned to permitted outlets
- manage outlet customers and services
- manage orders and operations
- process payments
- view inventory and reports for permitted outlets
- create purchasing records where granted

### Cashier / Reception

- search and create customers
- create and edit eligible orders
- view outlet orders
- process approved payments
- issue receipts
- initiate but not bypass operational transitions

### Laundry Operator

- view assigned or outlet-authorized orders
- execute permitted operational transitions
- add operational notes
- reject or return work through approved reprocessing rules
- view assigned work queue

### Driver / Delivery Staff

- view assigned delivery work
- record permitted pickup or delivery status
- must not view unrelated financial or employee records

### Accountant / Finance Staff

- view and manage permitted financial records
- reconcile payments
- manage refunds according to policy
- view accounting and financial reports
- must not perform operational transitions unless separately assigned

## 4. Permission Matrix

Legend: `A` = allowed, `S` = scoped to assigned outlet, `Own` = own profile or assigned work only, `-` = not allowed.

| Permission | Super Admin | Owner | Tenant Admin | Outlet Manager | Cashier | Operator | Driver | Finance |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Manage tenants | A | - | - | - | - | - | - | - |
| Manage subscription plans | A | - | - | - | - | - | - | - |
| Manage tenant profile | - | A | A | - | - | - | - | - |
| Manage outlets | - | A | A | S | - | - | - | - |
| Manage users and role assignments | - | A | A | S | - | - | - | - |
| View own profile | - | A | A | A | A | A | A | A |
| Manage customer | - | A | A | S | S | S view | - | S view |
| Manage service definitions | - | A | A | S prices | S view | S view | - | S view |
| Create order | - | A | A | S | S | - | - | - |
| Edit order before processing | - | A | A | S | S | - | - | - |
| View order | - | A | A | S | S | S | S assigned | S |
| Execute operational transition | - | A | A | S | - | S | - | - |
| Process payment | - | A | A | S | S | - | - | S |
| Issue refund | - | A | A | S approval | - | - | - | S |
| Manage inventory | - | A | A | S | S view | S consumption | - | S view |
| Manage purchase | - | A | A | S | - | - | - | S |
| Manage expense | - | A | A | S | - | - | - | S |
| View financial report | - | A | A | S | - | - | - | S |
| View operational report | - | A | A | S | S | S own team | S assigned | - |
| Manage CRM and promotions | - | A | A | S | S view | - | - | - |
| Manage subscriptions | - | A | A billing | - | - | - | - | - |

## 5. Outlet Scope Rules

- Tenant-wide roles may access configured tenant-wide resources.
- Outlet-scoped roles may access only explicit assigned outlet memberships.
- A request must resolve both tenant and outlet context.
- An object belongs to an outlet only if the tenant and outlet relationship is verified.
- Cross-outlet access must be denied before any related data is returned.

## 6. Permission Enforcement

Backend authorization must occur:

1. after authentication;
2. after tenant membership resolution;
3. after outlet assignment resolution;
4. before data access or mutation;
5. before returned object serialization.

Prisma queries must include tenant identifiers and, where applicable, outlet identifiers.

## 7. Recommended Permission Categories

- tenant management
- user management
- outlet management
- customer management
- service management
- order management
- operations
- payment management
- refund management
- inventory management
- purchasing
- finance
- reporting
- CRM
- subscription management
- audit viewing
