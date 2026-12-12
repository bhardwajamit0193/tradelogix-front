// Payment-method surcharge stored on an order as `paymentFee`: the card fee for "Pay by Card"
// (paymentMethod 'Razorpay') or the COD fee for Cash on Delivery / Partial COD.

export const isCodMethod = (paymentMethod) => paymentMethod === 'COD' || paymentMethod === 'PartialCOD';

/** Label for an order's payment fee line: "COD Handling Fee" for COD / Partial COD, "Processing Fee" for card */
export function getPaymentFeeLabel(paymentMethod) {
  return isCodMethod(paymentMethod) ? 'COD Handling Fee' : 'Processing Fee';
}
