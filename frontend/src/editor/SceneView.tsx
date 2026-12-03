import Room3DScene from "./Room3DScene";
import { Button } from "../ui";

const hasWebGL = (() => {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
})();

function NoWebGL({ onPlan }: { onPlan?: () => void }) {
  return (
    <div className="size-full grid place-items-center p-6 text-center">
      <div>
        <p className="mb-4 text-[14px]">
          Цей пристрій або браузер не підтримує 3D (WebGL).
          {onPlan && (
            <>
              <br />
              Скористайтеся 2D-планом.
            </>
          )}
        </p>
        {onPlan && (
          <Button variant="primary" onClick={onPlan}>
            Відкрити 2D-план
          </Button>
        )}
      </div>
    </div>
  );
}

/** 3D-сцена або пояснення, чому її немає. */
export default function SceneView({ onPlan }: { onPlan?: () => void }) {
  return hasWebGL ? <Room3DScene /> : <NoWebGL onPlan={onPlan} />;
}
