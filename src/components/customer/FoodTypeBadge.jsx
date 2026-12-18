export default function FoodTypeBadge({ type = "VEG", showLabel = false }) {
  const styles = {
    VEG: {
      border: "border-emerald-600",
      dot: "bg-emerald-600",
      label: "Veg",
    },
    NON_VEG: {
      border: "border-red-600",
      dot: "bg-red-600",
      label: "Non-Veg",
    },
    EGG: {
      border: "border-amber-500",
      dot: "bg-amber-500",
      label: "Egg",
    },
    VEGAN: {
      border: "border-teal-600",
      dot: "bg-teal-600",
      label: "Vegan",
    },
  };

  const current = styles[type] || styles.VEG;

  return (
    <span
      className="inline-flex items-center gap-1.5"
      title={current.label}
      aria-label={current.label}
    >
      <span
        className={`inline-flex h-4 w-4 items-center justify-center rounded-[3px] border-[1.5px] bg-white ${current.border}`}
      >
        <span className={`h-2 w-2 rounded-full ${current.dot}`} />
      </span>
      {showLabel && (
        <span className="text-xs font-medium text-stone-600">
          {current.label}
        </span>
      )}
    </span>
  );
}
