import AppLayout from "@/components/AppLayout";
import { StandardsTraining } from "@/components/standards/StandardsTraining";

/** Authenticated training does not request the confidential ISO workspace. */
export default function StandardsTrainingPage() {
  return (
    <AppLayout>
      <div className="stand-page-enter mx-auto w-full max-w-7xl p-4 md:p-8">
        <StandardsTraining />
      </div>
    </AppLayout>
  );
}
