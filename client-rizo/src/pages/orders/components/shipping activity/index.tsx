const steps = [
  {
    title: "Order was placed (Order ID: #32543)",
    description: "Your order has been placed successfully",
    time: "Tuesday 11:29 AM",
  },
  {
    title: "Pick-up",
    description: "Pick-up scheduled with courier",
    time: "Wednesday 11:29 AM",
  },
  {
    title: "Dispatched",
    description: "Item has been picked up by courier.",
    time: "Thursday 8:15 AM",
  },
  {
    title: "Package arrived",
    description: "Package arrived at an Amazon facility, NY",
    time: "Saturday 15:20 AM",
  },
  {
    title: "Dispatched for delivery",
    description: "Package has left an Amazon facility, NY",
    time: "Today 14:12 PM",
  },
  {
    title: "Delivery",
    description: "Package will be delivered by tomorrow",
    time: "",
  },
];

export default function ShippingActivity() {
  return (
    <div className="mx-auto p-6">
      <h2 className="mb-6 text-lg font-bold tracking-[-0.02em] text-bp-text">
        Shipping activity
      </h2>

      <div className="space-y-6">
        {steps.map((step, index) => (
          <div key={index} className="flex items-start gap-4">
            {/* Line + Dot */}
            <div className="relative flex flex-col items-center">
              <span className="relative z-10 size-3 rounded-full bg-bp-primary"></span>
              {index !== steps.length - 2 &&  index !== steps.length - 1 && (
                <span className="absolute left-1.4 top-5 h-[42px] w-0.5 bg-bp-border"></span>
              )}
            </div>

            {/* Content */}
            <div className="flex-1 gap-1">
              <h3 className="m-0 text-[15px] font-semibold text-bp-text">
                {step.title}
              </h3>
              <p className="m-0 text-sm text-bp-muted">{step.description}</p>
            </div>

            {/* Time */}
            <div className="bp-num whitespace-nowrap text-[13px] text-bp-faint">
              {step.time}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
