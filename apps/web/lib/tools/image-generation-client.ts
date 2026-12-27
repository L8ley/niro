const IMAGE_GEN_DISABLED_KEY = "image-generation-disabled"

export function getImageGenEnabled(): boolean {
  return localStorage.getItem(IMAGE_GEN_DISABLED_KEY) !== "true"
}

export function setImageGenEnabled(enabled: boolean): void {
  localStorage.setItem(IMAGE_GEN_DISABLED_KEY, String(!enabled))
}
