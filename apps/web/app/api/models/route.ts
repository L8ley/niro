import { getOpenRouterCatalog } from "@/lib/models"

export async function GET() {
  try {
    return Response.json({ data: await getOpenRouterCatalog() })
  } catch (error) {
    console.error("Failed to load model catalog:", error)
    return Response.json(
      { error: "Unable to load models. Please try again." },
      { status: 503 }
    )
  }
}
