import { fetchWithAuth } from '../store/authStore.js';
import { compressImageToWebP } from '../utils/imageCompressor.js';

const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';

export const DEFAULT_PLATFORM_SETTINGS = {
  platformName: 'TradeLogix',
  companyName: 'TradeLogix Solutions Private Limited',
  companyLogo: 'http://localhost:6543/uploads/1788592719273-logo.jpeg',
  favicon: '/favicon.svg',
  companyAddress: '',
  companyPhone: '',
  companyEmail: 'accounts@tradelogix.in',
  gstin: '',
  panNumber: '',
  cinNumber: '',
  warehouseLocation: '',
  supportEmail: 'support@tradelogix.in',
  websiteUrl: 'https://tradelogix.in',
  currencySymbol: '₹',
  hideOutOfStock: false,
  minOrderAmountEnabled: true,
  minOrderAmount: 5000,
};

export const DEFAULT_SMTP_SETTINGS = {
  host: 'smtp.mailgun.org',
  port: 587,
  secure: false,
  username: 'postmaster@tradelogix.in',
  password: '',
  fromEmail: 'no-reply@tradelogix.in',
  fromName: 'TradeLogix Wholesale',
  encryptionType: 'TLS',
  adminNotificationEmails: 'admin@tradelogix.in, orders@tradelogix.in',
  adminAlertNewOrder: true,
  adminAlertPaymentReceived: true,
  adminAlertLowStock: true,
  adminAlertCustomerSignup: false,
  customerOrderInvoiceAttached: true,
};

export const DEFAULT_EMAIL_TEMPLATES = [
  {
    templateKey: 'order_confirmation',
    name: 'Order Confirmation & Tax Invoice (Pending)',
    description: 'Dispatched to customer upon placing wholesale order with attached GST Tax Invoice PDF.',
    category: 'customer',
    subject: 'Order Confirmation: #{orderId} - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #0f172a; margin: 0; font-size: 20px;">Order Confirmation (Pending Processing)</h2>
    <span style="color: #64748b; font-size: 13px;">Official GST Commercial Tax Document Attached</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155;">Thank you for your order! We have received your wholesale order <strong>#{orderId}</strong> placed on {orderDate}.</p>
  <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #475569;"><strong>Invoice No:</strong> <span style="font-family: monospace; color: #0f172a;">{invoiceNumber}</span></p>
    <p style="margin: 4px 0; font-size: 13px; color: #475569;"><strong>Payment Method:</strong> {paymentMethod}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #475569;"><strong>Total Payable:</strong> <span style="font-weight: bold; color: #2563eb;">{totalAmount}</span></p>
    <p style="margin: 4px 0; font-size: 13px; color: #475569;"><strong>Delivery Location:</strong> {shippingState}</p>
  </div>
  <p style="font-size: 13px; color: #475569;">Your order is currently in <strong>Pending</strong> status while our fulfillment team verifies the inventory and prepares it for processing.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Warm regards,<br><strong>{companyName}</strong> Fulfillment & Billing Desk</p>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'invoiceNumber', 'orderDate', 'totalAmount', 'paymentMethod', 'shippingState', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'order_processing',
    name: 'Order In Processing & Fulfillment',
    description: 'Dispatched when order is confirmed and warehouse team begins picking, packing, and quality check.',
    category: 'customer',
    subject: 'Your Wholesale Order #{orderId} is Now Processing - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #3b82f6; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #1d4ed8; margin: 0; font-size: 20px;">Order in Processing & Warehouse Packing</h2>
    <span style="color: #64748b; font-size: 13px;">Fulfillment & Quality Inspection Active</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155;">Great news! Your wholesale order <strong>#{orderId}</strong> has been confirmed and has moved to the <strong>Processing</strong> stage.</p>
  <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #1e40af;"><strong>Status:</strong> <span style="font-weight: bold; color: #1d4ed8;">Under Fulfillment & Quality Check</span></p>
    <p style="margin: 4px 0; font-size: 13px; color: #1e40af;"><strong>Order Value:</strong> {totalAmount}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #1e40af;"><strong>Target Dispatch Date:</strong> {estimatedDispatch}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #1e40af;"><strong>Destination City:</strong> {shippingCity}</p>
  </div>
  <p style="font-size: 13px; color: #475569;">Our central logistics hub is currently picking, palletizing, and barcode-scanning your items. You will receive tracking details once the courier carrier picks up the consignment.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Best regards,<br><strong>{companyName}</strong> Warehouse Operations</p>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'totalAmount', 'orderDate', 'estimatedDispatch', 'shippingCity', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'payment_verified',
    name: 'Offline Bank Transfer (NEFT/RTGS) Verified',
    description: 'Sent to customer when offline payment receipt/UTR number is verified by the accounts team.',
    category: 'customer',
    subject: 'Payment Verified for Order #{orderId} - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #059669; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #059669; margin: 0; font-size: 20px;">Payment Verified & Cleared</h2>
    <span style="color: #64748b; font-size: 13px;">Electronic Bank Settlement Confirmation</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155;">We are pleased to inform you that your offline bank transfer of <strong>{totalAmount}</strong> for Order <strong>#{orderId}</strong> (UTR Reference: <code style="font-weight: bold; color: #0f172a;">{utrNumber}</code>) has been successfully verified.</p>
  <p style="font-size: 14px; color: #334155;">Your order has now moved to fulfillment and is being prepped for dispatch.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Regards,<br><strong>{companyName}</strong> Finance & Accounts</p>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'totalAmount', 'utrNumber', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'order_dispatched',
    name: 'Order Dispatched & Tracking Details',
    description: 'Sent to customer when logistics carrier and airway bill tracking number are generated.',
    category: 'customer',
    subject: 'Your Wholesale Order #{orderId} Has Been Dispatched! - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #2563eb; margin: 0; font-size: 20px;">Your Shipment is En Route</h2>
    <span style="color: #64748b; font-size: 13px;">Logistics & Airway Bill Dispatch Details</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155;">Your wholesale order <strong>#{orderId}</strong> has departed our central warehouse hub and is with our logistics courier partner.</p>
  <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #475569;"><strong>Carrier:</strong> {carrierName}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #475569;"><strong>Tracking AWB:</strong> <span style="font-family: monospace; font-weight: bold; color: #0f172a;">{trackingNumber}</span></p>
    <p style="margin: 4px 0; font-size: 13px; color: #475569;"><strong>Destination:</strong> {shippingCity}, {shippingState}</p>
  </div>
  <p style="font-size: 13px; color: #475569;">You can track the live movement of your consignments directly via the courier tracking portal.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Best regards,<br><strong>{companyName}</strong> Logistics Team</p>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'carrierName', 'trackingNumber', 'shippingCity', 'shippingState', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'order_delivered',
    name: 'Order Delivered & Handover Confirmation',
    description: 'Dispatched to customer upon successful delivery of consignment at customer address.',
    category: 'customer',
    subject: 'Order #{orderId} Delivered Successfully - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #10b981; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #047857; margin: 0; font-size: 20px;">Consignment Delivered Successfully</h2>
    <span style="color: #64748b; font-size: 13px;">Proof of Delivery & Handover Complete</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155;">We are pleased to inform you that your wholesale consignment for Order <strong>#{orderId}</strong> was delivered on {deliveredDate}.</p>
  <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #065f46;"><strong>Order Reference:</strong> #{orderId}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #065f46;"><strong>Tax Invoice No:</strong> {invoiceNumber}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #065f46;"><strong>Delivered At:</strong> {shippingAddress}</p>
  </div>
  <p style="font-size: 13px; color: #475569;">Please inspect the delivered stock. For any carton transit damage or quantity discrepancy, kindly report within 48 hours to our support desk at <a href="mailto:{supportEmail}" style="color: #2563eb; font-weight: bold;">{supportEmail}</a>.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Thank you for partnering with us,<br><strong>{companyName}</strong> Account Operations</p>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'deliveredDate', 'shippingAddress', 'invoiceNumber', 'supportEmail', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'order_cancelled',
    name: 'Order Cancelled & Refund Information',
    description: 'Sent to customer when an order is cancelled, explaining the reason and refund settlement details.',
    category: 'customer',
    subject: 'Order #{orderId} Has Been Cancelled - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #ef4444; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #b91c1c; margin: 0; font-size: 20px;">Order Cancellation Notice</h2>
    <span style="color: #64748b; font-size: 13px;">Commercial Order Status Update</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155;">This email is to notify you that your wholesale order <strong>#{orderId}</strong> has been cancelled.</p>
  <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #991b1b;"><strong>Reason for Cancellation:</strong> {cancelReason}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #991b1b;"><strong>Order Value:</strong> {totalAmount}</p>
  </div>
  <p style="font-size: 13px; color: #475569;">If any advance payment was deducted, the refund has been initiated to your original payment method or credited to your wholesale account balance. For any questions, contact us at <a href="mailto:{supportEmail}" style="color: #2563eb; font-weight: bold;">{supportEmail}</a>.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Sincerely,<br><strong>{companyName}</strong> Customer Care Desk</p>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'cancelReason', 'totalAmount', 'supportEmail', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'admin_new_order',
    name: 'Admin New High-Value Order Alert',
    description: 'Dispatched to admin notification recipients whenever a new wholesale order is received.',
    category: 'admin',
    subject: '[ALERT] New Wholesale Order #{orderId} - {totalAmount}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #d97706; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #d97706; margin: 0; font-size: 20px;">Admin Alert: New Wholesale Order</h2>
    <span style="color: #64748b; font-size: 13px;">Storefront B2B Purchase Notification</span>
  </div>
  <p style="font-size: 14px; color: #334155;">A new order <strong>#{orderId}</strong> has just been placed.</p>
  <div style="background: #fffbeb; border: 1px solid #fef3c7; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Buyer Entity:</strong> {customerName}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Order Total:</strong> <span style="font-weight: bold;">{totalAmount}</span></p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Payment Method:</strong> {paymentMethod}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>GSTIN:</strong> {gstin}</p>
  </div>
  <div style="margin-top: 24px;">
    <a href="{adminOrderUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 13px;">Open Order in Admin Panel</a>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'totalAmount', 'paymentMethod', 'gstin', 'adminOrderUrl', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'admin_low_stock',
    name: 'Admin Alert: Low Inventory Stock Buffer',
    description: 'Dispatched to warehouse and procurement managers when SKU inventory drops below safety threshold.',
    category: 'admin',
    subject: '[STOCK WARNING] Low Inventory for SKU: {productSku} - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #ea580c; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #c2410c; margin: 0; font-size: 20px;">Low Inventory Warning Alert</h2>
    <span style="color: #64748b; font-size: 13px;">Warehouse Stock Buffer Trigger</span>
  </div>
  <p style="font-size: 14px; color: #334155;">SKU <strong>{productSku}</strong> ({productName}) has reached low stock threshold.</p>
  <div style="background: #fff7ed; border: 1px solid #fed7aa; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #9a3412;"><strong>Product:</strong> {productName}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #9a3412;"><strong>SKU:</strong> {productSku}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #9a3412;"><strong>Current Available Units:</strong> <span style="font-weight: bold; color: #dc2626;">{currentStock} units</span></p>
    <p style="margin: 4px 0; font-size: 13px; color: #9a3412;"><strong>Reorder Threshold:</strong> {threshold} units</p>
  </div>
  <div style="margin-top: 24px;">
    <a href="{inventoryUrl}" style="display: inline-block; background: #ea580c; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 13px;">View SKU in Inventory Desk</a>
  </div>
</div>`,
    variables: ['productName', 'productSku', 'currentStock', 'threshold', 'inventoryUrl', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'auth_otp',
    name: 'OTP Authentication & Security Code',
    description: 'Sent for customer verification, login authentication, and critical security actions.',
    category: 'auth',
    subject: '{otpCode} is your {companyName} verification code',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 540px; margin: auto; padding: 32px; border: 1px solid #e2e8f0; border-radius: 16px; background: #ffffff; text-align: center;">
  <h2 style="color: #0f172a; margin-top: 0; font-size: 22px;">Security Authentication Code</h2>
  <p style="color: #475569; font-size: 14px;">Use the verification code below to verify your session on <strong>{companyName}</strong>:</p>
  <div style="background: #f1f5f9; border: 1px dashed #cbd5e1; padding: 18px; border-radius: 12px; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #2563eb; margin: 24px 0; font-family: monospace;">
    {otpCode}
  </div>
  <p style="color: #64748b; font-size: 12px; margin-bottom: 0;">This code will expire in 10 minutes. Never share your verification code with anyone.</p>
</div>`,
    variables: ['otpCode', 'customerName', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'customer_pending_approval',
    name: 'Customer Account Pending Approval',
    description: 'Sent to customer upon registering their account or when status is set to Pending Approval.',
    category: 'customer',
    subject: 'Your {companyName} Wholesale Account is Pending Approval',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #f59e0b; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #0f172a; margin: 0; font-size: 20px;">Wholesale Registration Under Review</h2>
    <span style="color: #b45309; font-size: 13px; font-weight: bold;">Status: Pending Administrative Approval</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155; line-height: 1.6;">Thank you for registering with <strong>{companyName}</strong>. Your wholesale B2B account onboarding application has been successfully submitted and is currently being vetted by our trade compliance team.</p>
  <div style="background: #fffbeb; border: 1px solid #fef3c7; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Account Status:</strong> Pending Approval</p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Next Step:</strong> Verification of GST / business documentation and pricing assignment.</p>
  </div>
  <p style="font-size: 13px; color: #475569; line-height: 1.6;">You will receive an automated notification as soon as your account credentials and tiered pricing have been approved.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Warm regards,<br><strong>{companyName}</strong> Onboarding Desk<br>Email: {supportEmail} | Phone: {companyPhone}</p>
  </div>
</div>`,
    variables: ['customerName', 'companyName', 'supportEmail', 'companyPhone'],
    enabled: true,
  },
  {
    templateKey: 'customer_approved',
    name: 'Customer Account Approved',
    description: 'Sent to customer when their wholesale account is reviewed and approved by an administrator.',
    category: 'customer',
    subject: 'Congratulations! Your {companyName} Wholesale Account is Approved',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #10b981; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #0f172a; margin: 0; font-size: 20px;">Account Approved & Wholesale Pricing Unlocked</h2>
    <span style="color: #047857; font-size: 13px; font-weight: bold;">Status: Approved</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155; line-height: 1.6;">We are pleased to inform you that your wholesale B2B account with <strong>{companyName}</strong> has been <strong>Approved</strong>!</p>
  <div style="background: #f0fdf4; border: 1px solid #dcfce7; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #166534;"><strong>Account Status:</strong> Active & Approved</p>
    <p style="margin: 4px 0; font-size: 13px; color: #166534;"><strong>Assigned Price Tier:</strong> {priceGroup}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #166534;"><strong>Fulfillment Hub:</strong> {warehouse}</p>
  </div>
  <p style="font-size: 13px; color: #475569; line-height: 1.6;">You can now log in, browse wholesale catalogs, view tier discounts, and book purchase orders directly.</p>
  <div style="margin: 24px 0; text-align: center;">
    <a href="{portalUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 14px;">Access Wholesale Storefront</a>
  </div>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Warm regards,<br><strong>{companyName}</strong> Accounts & Merchant Support<br>Email: {supportEmail}</p>
  </div>
</div>`,
    variables: ['customerName', 'companyName', 'priceGroup', 'warehouse', 'portalUrl', 'supportEmail'],
    enabled: true,
  },
  {
    templateKey: 'customer_rejected',
    name: 'Customer Account Rejected',
    description: 'Sent to customer when their wholesale application cannot be approved.',
    category: 'customer',
    subject: 'Update regarding your {companyName} Account Application',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #e11d48; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #0f172a; margin: 0; font-size: 20px;">Wholesale Application Status Update</h2>
    <span style="color: #be123c; font-size: 13px; font-weight: bold;">Status: Rejected</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155; line-height: 1.6;">Thank you for your interest in partnering with <strong>{companyName}</strong>. Following a review of your business registration credentials, we regret to inform you that we are unable to approve your wholesale account at this time.</p>
  <div style="background: #fff1f2; border: 1px solid #ffe4e6; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #9f1239;"><strong>Account Status:</strong> Application Rejected</p>
    <p style="margin: 4px 0; font-size: 13px; color: #9f1239;"><strong>Reason:</strong> {rejectionReason}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #9f1239;">You can sign in at {portalUrl} to correct your details and resubmit your application, or contact our support desk if you believe this decision was made in error.</p>
  </div>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Warm regards,<br><strong>{companyName}</strong> Compliance Desk<br>Email: {supportEmail}</p>
  </div>
</div>`,
    variables: ['customerName', 'companyName', 'supportEmail', 'rejectionReason', 'portalUrl'],
    enabled: true,
  },
  {
    templateKey: 'customer_suspended',
    name: 'Customer Account Suspended',
    description: 'Sent to customer when their wholesale account is temporarily suspended.',
    category: 'customer',
    subject: 'Notice: Your {companyName} Account has been Suspended',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #f97316; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #0f172a; margin: 0; font-size: 20px;">Account Suspended Notice</h2>
    <span style="color: #c2410c; font-size: 13px; font-weight: bold;">Status: Suspended</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155; line-height: 1.6;">Please be advised that your wholesale customer account with <strong>{companyName}</strong> has been temporarily suspended.</p>
  <div style="background: #fff7ed; border: 1px solid #ffedd5; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #9a3412;"><strong>Account Status:</strong> Suspended</p>
    <p style="margin: 4px 0; font-size: 13px; color: #9a3412;">Wholesale catalog pricing and order placement privileges have been temporarily paused.</p>
  </div>
  <p style="font-size: 13px; color: #475569; line-height: 1.6;">To restore your account standing or discuss pending matters, please contact your account representative.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Warm regards,<br><strong>{companyName}</strong> Credit & Operations Team<br>Email: {supportEmail}</p>
  </div>
</div>`,
    variables: ['customerName', 'companyName', 'supportEmail'],
    enabled: true,
  },
  {
    templateKey: 'customer_blocked',
    name: 'Customer Account Blocked',
    description: 'Sent to customer when their account access is blocked by an administrator.',
    category: 'customer',
    subject: 'Notice: Your {companyName} Account Access Blocked',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #64748b; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #0f172a; margin: 0; font-size: 20px;">Account Access Revoked</h2>
    <span style="color: #475569; font-size: 13px; font-weight: bold;">Status: Blocked</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155; line-height: 1.6;">Notice is hereby given that access to your account on <strong>{companyName}</strong> has been blocked by our administrative team.</p>
  <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #334155;"><strong>Account Status:</strong> Blocked</p>
    <p style="margin: 4px 0; font-size: 13px; color: #334155;">All login sessions and transaction privileges have been deactivated.</p>
  </div>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Warm regards,<br><strong>{companyName}</strong> Administration<br>Email: {supportEmail}</p>
  </div>
</div>`,
    variables: ['customerName', 'companyName', 'supportEmail'],
    enabled: true,
  },
  // Order confirmation / cancellation / refund workflow (mirrors backend order-workflow-email-templates.ts)
  {
    templateKey: 'order_confirmed',
    name: 'Confirmed',
    description: 'Sent to customer when an admin confirms the order (stock reserved, payment/terms accepted) before warehouse processing starts.',
    category: 'customer',
    subject: 'Your Order #{orderId} is Confirmed - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #10b981; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #047857; margin: 0; font-size: 20px;">Confirmed</h2>
    <span style="color: #64748b; font-size: 13px;">Your order has been reviewed and accepted</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155;">Thank you for your order. We're pleased to confirm that order <strong>#{orderId}</strong> has been accepted and your items are reserved.</p>
  <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #065f46;"><strong>Order Date:</strong> {orderDate}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #065f46;"><strong>Order Value:</strong> {totalAmount}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #065f46;"><strong>Payment Method:</strong> {paymentMethod}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #065f46;"><strong>Delivery To:</strong> {shippingAddress}</p>
  </div>
  <p style="font-size: 13px; color: #475569;">Our warehouse team will begin packing shortly. You'll receive another update with tracking details once your consignment is dispatched.</p>
  <p style="font-size: 13px; color: #475569;">Questions? Reach us at <a href="mailto:{supportEmail}" style="color: #2563eb; font-weight: bold;">{supportEmail}</a>.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Best regards,<br><strong>{companyName}</strong> Order Desk</p>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'orderDate', 'totalAmount', 'paymentMethod', 'shippingAddress', 'supportEmail', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'order_cancelled_payment_failed',
    name: 'Order Cancelled — Payment Not Received',
    description: 'Sent to customer when an admin cancels an order because payment failed or was not received. No refund is involved.',
    category: 'customer',
    subject: 'Order #{orderId} Cancelled — Payment Not Received - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #ef4444; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #b91c1c; margin: 0; font-size: 20px;">Order Cancelled — Payment Not Received</h2>
    <span style="color: #64748b; font-size: 13px;">Order Status Update</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155;">We were unable to receive payment for your order <strong>#{orderId}</strong>, so it has been cancelled and the reserved items have been released.</p>
  <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #991b1b;"><strong>Reason:</strong> {cancelReason}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #991b1b;"><strong>Order Value:</strong> {totalAmount}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #991b1b;"><strong>Payment Method:</strong> {paymentMethod}</p>
  </div>
  <p style="font-size: 13px; color: #475569;">No amount has been charged for this order. If money was debited from your account, please reply with your transaction reference and we'll investigate right away.</p>
  <p style="font-size: 13px; color: #475569;">You're welcome to place the order again at any time. For help, contact <a href="mailto:{supportEmail}" style="color: #2563eb; font-weight: bold;">{supportEmail}</a>.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Sincerely,<br><strong>{companyName}</strong> Customer Care</p>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'cancelReason', 'totalAmount', 'paymentMethod', 'supportEmail', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'order_cancelled_refund_initiated',
    name: 'Order Cancelled — Refund Initiated',
    description: 'Sent to customer when an order is cancelled at their request (e.g. delivery delay) and a refund of the paid amount has been initiated.',
    category: 'customer',
    subject: 'Order #{orderId} Cancelled — Refund of {refundAmount} Initiated - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #f59e0b; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #b45309; margin: 0; font-size: 20px;">Order Cancelled — Refund Initiated</h2>
    <span style="color: #64748b; font-size: 13px;">Cancellation & Refund Update</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155;">As requested, your order <strong>#{orderId}</strong> has been cancelled. We've started processing a refund for the amount you paid.</p>
  <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Reason:</strong> {cancelReason}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Order Value:</strong> {totalAmount}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Refund Amount:</strong> <span style="font-weight: bold;">{refundAmount}</span></p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Expected Timeline:</strong> {refundTimeline}</p>
  </div>
  <p style="font-size: 13px; color: #475569;">The refund will be sent to your original payment method or registered bank account. We'll email you the transaction reference as soon as it has been processed.</p>
  <p style="font-size: 13px; color: #475569;">We're sorry for the inconvenience. For any questions, contact <a href="mailto:{supportEmail}" style="color: #2563eb; font-weight: bold;">{supportEmail}</a>.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Sincerely,<br><strong>{companyName}</strong> Customer Care</p>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'cancelReason', 'totalAmount', 'refundAmount', 'refundTimeline', 'supportEmail', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'order_refund_processed',
    name: 'Refund Processed',
    description: 'Sent to customer once an admin records that the manual refund for a cancelled order has been paid out.',
    category: 'customer',
    subject: 'Refund of {refundAmount} Processed for Order #{orderId} - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #10b981; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #047857; margin: 0; font-size: 20px;">Your Refund Has Been Processed</h2>
    <span style="color: #64748b; font-size: 13px;">Refund Confirmation</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155;">The refund for your cancelled order <strong>#{orderId}</strong> has been processed.</p>
  <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #065f46;"><strong>Refund Amount:</strong> <span style="font-weight: bold;">{refundAmount}</span></p>
    <p style="margin: 4px 0; font-size: 13px; color: #065f46;"><strong>Refund Method:</strong> {refundMethod}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #065f46;"><strong>Transaction Reference:</strong> {refundReference}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #065f46;"><strong>Processed On:</strong> {refundedDate}</p>
  </div>
  <p style="font-size: 13px; color: #475569;">Depending on your bank, it may take 2–3 business days for the amount to reflect in your account. If you don't see it after that, please share the reference above with your bank or contact us at <a href="mailto:{supportEmail}" style="color: #2563eb; font-weight: bold;">{supportEmail}</a>.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Sincerely,<br><strong>{companyName}</strong> Accounts Team</p>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'refundAmount', 'refundMethod', 'refundReference', 'refundedDate', 'supportEmail', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'admin_refund_pending',
    name: 'Admin Refund Action Required',
    description: 'Sent to admin notification recipients when a customer-requested cancellation needs a manual refund to be processed.',
    category: 'admin',
    subject: '[ACTION REQUIRED] Refund {refundAmount} for Cancelled Order #{orderId}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #d97706; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #d97706; margin: 0; font-size: 20px;">Manual Refund Required</h2>
    <span style="color: #64748b; font-size: 13px;">Customer-Requested Cancellation</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Order <strong>#{orderId}</strong> was cancelled at the customer's request. Please process the refund below and record the transaction reference on the order page.</p>
  <div style="background: #fffbeb; border: 1px solid #fef3c7; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Customer:</strong> {customerName}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Refund Amount:</strong> <span style="font-weight: bold;">{refundAmount}</span></p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Order Value:</strong> {totalAmount}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Original Payment:</strong> {paymentMethod}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Payment Reference:</strong> {paymentReference}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #92400e;"><strong>Cancellation Reason:</strong> {cancelReason}</p>
  </div>
  <div style="margin-top: 24px;">
    <a href="{adminOrderUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 13px;">Open Order in Admin Panel</a>
  </div>
</div>`,
    variables: ['orderId', 'customerName', 'refundAmount', 'totalAmount', 'paymentMethod', 'paymentReference', 'cancelReason', 'adminOrderUrl', 'companyName'],
    enabled: true,
  },
  {
    templateKey: 'cart_link_shared',
    name: 'Cart Link',
    description: 'Sent from Cart Links when an admin emails a prepared cart to a customer. Opening the link fills their cart with these products and takes them to checkout.',
    category: 'customer',
    subject: 'Your order is ready to check out - {companyName}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
  <div style="border-bottom: 2px solid #4f46e5; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #4338ca; margin: 0; font-size: 20px;">Your order is ready</h2>
    <span style="color: #64748b; font-size: 13px;">We've put the products in a cart for you</span>
  </div>
  <p style="font-size: 14px; color: #334155;">Dear <strong>{customerName}</strong>,</p>
  <p style="font-size: 14px; color: #334155;">We've prepared an order for you: <strong>{itemCount} product(s), {unitCount} unit(s)</strong>. Open the link below to review it and check out.</p>
  <div style="background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <p style="margin: 4px 0; font-size: 13px; color: #3730a3;"><strong>Products:</strong> {productList}</p>
    <p style="margin: 4px 0; font-size: 13px; color: #3730a3;"><strong>Estimated Total:</strong> {estimatedTotal} (incl. GST)</p>
  </div>
  <p style="text-align: center; margin: 24px 0;">
    <a href="{cartLink}" style="display: inline-block; background: #4f46e5; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 14px; padding: 12px 24px; border-radius: 8px;">Review and check out</a>
  </p>
  <p style="font-size: 12px; color: #64748b;">If the button doesn't work, copy this link into your browser: <a href="{cartLink}" style="color: #2563eb;">{cartLink}</a></p>
  <p style="font-size: 13px; color: #475569;">Sign in with your registered mobile number when asked. Opening the link replaces what is currently in your cart with these products. Final prices are confirmed at checkout.</p>
  <p style="font-size: 13px; color: #475569;">Questions? Reach us at <a href="mailto:{supportEmail}" style="color: #2563eb; font-weight: bold;">{supportEmail}</a>.</p>
  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f1f5f9; color: #64748b; font-size: 12px;">
    <p style="margin: 0;">Best regards,<br><strong>{companyName}</strong> Sales Team</p>
  </div>
</div>`,
    variables: ['customerName', 'itemCount', 'unitCount', 'productList', 'estimatedTotal', 'cartLink', 'supportEmail', 'companyName'],
    enabled: true,
  },
];

/**
 * Fetch Platform / Company Settings from Backend API
 */
export async function fetchPlatformSettingsApi() {
  try {
    // Public read used by the storefront (footer, about/contact/policy pages, invoices);
    // saving goes through the admin-only /api/logix-portal path
    const res = await fetch(`${API_URL}/api/settings/platform`, {
      headers: { 'Content-Type': 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      return { ...DEFAULT_PLATFORM_SETTINGS, ...(data.data || data) };
    }
  } catch (err) {
    console.warn('Failed to fetch platform settings from API, using fallback:', err);
  }
  return { ...DEFAULT_PLATFORM_SETTINGS };
}

/**
 * Save Platform / Company Settings to Backend Database
 */
export async function savePlatformSettingsApi(payload) {
  try {
    const res = await fetch(`${API_URL}/api/logix-portal/settings/platform`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      return { success: true, data: data.data || data };
    }
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'Failed to save platform settings');
  } catch (err) {
    console.error('Error in savePlatformSettingsApi:', err);
    throw err;
  }
}

/**
 * Fetch SMTP Settings from Backend API
 */
export async function fetchSmtpSettingsApi() {
  try {
    const res = await fetch(`${API_URL}/api/logix-portal/settings/smtp`, {
      headers: { 'Content-Type': 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      return { ...DEFAULT_SMTP_SETTINGS, ...(data.data || data) };
    }
  } catch (err) {
    console.warn('Failed to fetch SMTP settings from API, using fallback:', err);
  }
  return { ...DEFAULT_SMTP_SETTINGS };
}

/**
 * Save SMTP Settings to Backend Database
 */
export async function saveSmtpSettingsApi(payload) {
  try {
    const res = await fetch(`${API_URL}/api/logix-portal/settings/smtp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      return { success: true, data: data.data || data };
    }
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'Failed to save SMTP settings');
  } catch (err) {
    console.error('Error in saveSmtpSettingsApi:', err);
    throw err;
  }
}

/**
 * Send Live Diagnostic SMTP Test Email
 */
export async function sendTestSmtpEmailApi(targetEmail, smtpConfig = {}) {
  try {
    const res = await fetch(`${API_URL}/api/logix-portal/settings/smtp/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetEmail, ...smtpConfig }),
    });
    const data = await res.json();
    if (res.ok && data.success !== false) {
      return { success: true, message: data.message || `Test email sent successfully to ${targetEmail}!` };
    }
    throw new Error(data.message || 'SMTP Connection Test Failed');
  } catch (err) {
    console.error('Error in sendTestSmtpEmailApi:', err);
    throw err;
  }
}

/**
 * Upload Company Logo Image
 */
export async function uploadCompanyLogoApi(file) {
  try {
    const processedFile = await compressImageToWebP(file);
    const formData = new FormData();
    formData.append('file', processedFile);

    const res = await fetchWithAuth(`${API_URL}/media/upload`, {
      method: 'POST',
      body: formData,
    });
    if (res.ok) {
      const data = await res.json();
      const url = data.url || data.filePath || (data.data && data.data.url) || `${API_URL}/uploads/${data.filename || file.name}`;
      return url;
    }
    throw new Error('Upload failed');
  } catch (err) {
    console.error('Logo upload error:', err);
    throw err;
  }
}

/**
 * Fetch all email templates
 */
export async function fetchEmailTemplatesApi() {
  try {
    const res = await fetch(`${API_URL}/api/logix-portal/settings/email-templates`, {
      headers: { 'Content-Type': 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      return Array.isArray(data) ? data : (data.data || DEFAULT_EMAIL_TEMPLATES);
    }
  } catch (err) {
    console.warn('Failed to fetch email templates from API:', err);
  }
  return DEFAULT_EMAIL_TEMPLATES;
}

/**
 * Save an email template
 */
export async function saveEmailTemplateApi(templateKey, payload) {
  try {
    const res = await fetch(`${API_URL}/api/logix-portal/settings/email-templates/${encodeURIComponent(templateKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      return { success: true, data: data.data || data };
    }
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'Failed to save email template');
  } catch (err) {
    console.error(`Error saving email template ${templateKey}:`, err);
    throw err;
  }
}

/**
 * Reset an email template to default
 */
export async function resetEmailTemplateApi(templateKey) {
  try {
    const res = await fetch(`${API_URL}/api/logix-portal/settings/email-templates/${encodeURIComponent(templateKey)}/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      return { success: true, data: data.data || data };
    }
  } catch (err) {
    console.error(`Error resetting email template ${templateKey}:`, err);
    throw err;
  }
}

export const DEFAULT_FOOTER_SETTINGS = {
  brandName: 'TradeLogix Wholesale',
  brandLogo: 'http://localhost:6543/uploads/1788592719273-logo.jpeg',
  brandDescription: 'Empowering global B2B & retail commerce with scalable hardware solutions and verified OEM partnerships.',
  supportEmail: 'sales@tradelogix.in',
  supportPhone: '',
  supportAddress: '',
  workingHours: 'Mon - Sat: 9:30 AM - 6:30 PM IST',
  copyrightText: '© 2026 TradeLogix Wholesale Commerce. All rights reserved.',
  bottomNotice: 'ISO 9001:2015 Certified Wholesale Distributor • GST Registered Entity • 256-bit SSL Encrypted',
  facebookUrl: 'https://facebook.com',
  twitterUrl: 'https://twitter.com',
  instagramUrl: 'https://instagram.com',
  linkedinUrl: 'https://linkedin.com',
  youtubeUrl: 'https://youtube.com',
  columns: [
    {
      title: 'Quick Links',
      links: [
        { label: 'Bulk Hardware Catalog', url: '/shop' },
        { label: 'About TradeLogix', url: '/about' },
        { label: 'Contact Sales Desk', url: '/contact' },
        { label: 'B2B Buyer Registration', url: '/login' },
      ],
    },
    {
      title: 'Categories',
      links: [
        { label: 'Audio & Sound', url: '/shop?category=Audio' },
        { label: 'Monitors & Displays', url: '/shop?category=Displays' },
        { label: 'Keyboards & Peripherals', url: '/shop?category=Peripherals' },
        { label: 'Smart Wearables', url: '/shop?category=Wearables' },
      ],
    },
    {
      title: 'Support & Policies',
      links: [
        { label: 'Privacy Policy', url: '/privacy-policy' },
        { label: 'Terms & Conditions of Sale', url: '/terms' },
        { label: 'Refund & Return Policy', url: '/refund-policy' },
        { label: 'Shipping & Freight Logistics', url: '/shipping-policy' },
      ],
    },
  ],
  showNewsletter: true,
  newsletterHeading: 'Subscribe to Wholesale Trade Alerts',
  newsletterSubheading: 'Get weekly price drops, factory surplus alerts, and B2B volume discount circulars.',
};

/**
 * Fetch footer settings from API
 */
export async function fetchFooterSettingsApi() {
  try {
    const res = await fetch(`${API_URL}/api/settings/footer`, {
      headers: { 'Content-Type': 'application/json' },
    });
    if (res.ok) {
      const json = await res.json();
      const data = (json && json.data) ? json.data : json;
      return data || DEFAULT_FOOTER_SETTINGS;
    }
  } catch (err) {
    console.warn('Failed to fetch footer settings from API:', err);
  }
  return DEFAULT_FOOTER_SETTINGS;
}

/**
 * Save footer settings to API
 */
export async function saveFooterSettingsApi(payload) {
  try {
    const res = await fetch(`${API_URL}/api/logix-portal/settings/footer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      return { success: true, data };
    }
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'Failed to save footer settings');
  } catch (err) {
    console.error('Error saving footer settings:', err);
    throw err;
  }
}


