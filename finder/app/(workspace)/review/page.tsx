import { ReviewView } from "./review-view";

// This protected page is behind a client-side session check; skip instant-nav validation for this segment.
export const instant = false;

export default function ReviewPage() {
  return <ReviewView />;
}
