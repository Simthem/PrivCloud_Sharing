import { NextApiRequest, NextApiResponse } from "next";
import { proxyToApi } from "../../utils/apiProxy.server";

export const config = {
  api: {
    bodyParser: false,
    externalResolver: true,
  },
};

const apiURL = process.env.API_URL || "http://127.0.0.1:8080";

// A proxy to the API server only used in development.
// In production this route gets overridden by Caddy.
export default (req: NextApiRequest, res: NextApiResponse) =>
  proxyToApi(req, res, apiURL);
