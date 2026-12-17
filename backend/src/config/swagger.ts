import swaggerJsdoc from 'swagger-jsdoc';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'SpiceCraft Kitchen — Restaurant Management & Food Ordering API',
      version: '1.0.0',
      description:
        'Complete RESTful API for Online Food Ordering, Kitchen Display System, Inventory & Recipe Deduction, Table Reservations, QR Dine-In, Delivery Partner OTP, and Multi-Branch Analytics.',
    },
    servers: [{ url: '/api/v1', description: 'API v1' }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    security: [{ bearerAuth: [] }],
    paths: {
      '/auth/register': { post: { tags: ['Auth'], summary: 'Register new customer' } },
      '/auth/login': { post: { tags: ['Auth'], summary: 'Login with email and password' } },
      '/auth/refresh': { post: { tags: ['Auth'], summary: 'Rotate JWT refresh token' } },
      '/auth/me': { get: { tags: ['Auth'], summary: 'Get authenticated user & profile' } },
      '/branches': {
        get: { tags: ['Branches'], summary: 'List active restaurant branches' },
        post: { tags: ['Branches'], summary: 'Create a branch (Super Admin)' },
      },
      '/categories': {
        get: { tags: ['Catalog'], summary: 'List food categories' },
        post: { tags: ['Catalog'], summary: 'Create category (Admin)' },
      },
      '/foods': {
        get: { tags: ['Catalog'], summary: 'Search, filter & paginate food items' },
        post: { tags: ['Catalog'], summary: 'Create food item (Admin)' },
      },
      '/cart': {
        get: { tags: ['Cart'], summary: 'Get cart with server-calculated totals' },
        delete: { tags: ['Cart'], summary: 'Clear cart' },
      },
      '/orders': {
        get: { tags: ['Orders'], summary: 'List orders (scoped by role & branch)' },
        post: { tags: ['Orders'], summary: 'Place order with idempotency & DB price check' },
      },
      '/orders/{id}/status': {
        patch: { tags: ['Orders'], summary: 'Transition order status with stock hooks' },
      },
      '/payments/create-order': {
        post: { tags: ['Payments'], summary: 'Create Razorpay test-mode order' },
      },
      '/payments/verify': {
        post: { tags: ['Payments'], summary: 'Verify Razorpay HMAC signature' },
      },
      '/kitchen/orders': {
        get: { tags: ['Kitchen'], summary: 'Get active KDS order queue' },
      },
      '/tables': {
        get: { tags: ['Tables'], summary: 'List branch tables & QR codes' },
        post: { tags: ['Tables'], summary: 'Create table with QR code' },
      },
      '/reservations': {
        get: { tags: ['Reservations'], summary: 'List table reservations' },
        post: { tags: ['Reservations'], summary: 'Book table with overlap & capacity check' },
      },
      '/dine-in/session/start': {
        post: { tags: ['Dine-In'], summary: 'Start QR table dine-in session' },
      },
      '/inventory': {
        get: { tags: ['Inventory'], summary: 'List branch inventory stock' },
      },
      '/deliveries': {
        get: { tags: ['Deliveries'], summary: 'List delivery assignments' },
      },
      '/analytics/dashboard': {
        get: { tags: ['Analytics'], summary: 'Get real-time KPIs and chart series' },
      },
      '/invoices/{orderId}/pdf': {
        get: { tags: ['Invoices'], summary: 'Download PDF tax invoice' },
      },
    },
  },
  apis: [],
};

export const swaggerSpec = swaggerJsdoc(options);
