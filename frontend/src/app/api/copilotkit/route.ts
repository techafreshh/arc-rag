import { NextRequest } from "next/server";
import {
  CopilotRuntime,
  EmptyAdapter,
  copilotRuntimeNextJSAppRouterEndpoint,
} from "@copilotkit/runtime";
import { HttpAgent } from "@ag-ui/client";

export const POST = async (req: NextRequest) => {
  try {
    const backendUrl =
      process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";
    const serviceAdapter = new EmptyAdapter();
    const runtime = new CopilotRuntime({
      agents: {
        default: new HttpAgent({ url: `${backendUrl}/ag-ui` }),
      },
    });
    const { handleRequest } = copilotRuntimeNextJSAppRouterEndpoint({
      runtime,
      serviceAdapter,
      endpoint: "/api/copilotkit",
    });
    return await handleRequest(req);
  } catch (error) {
    console.error("CopilotKit backend unavailable:", error);
    return Response.json({ error: "backend unavailable" }, { status: 503 });
  }
};
