import axios from "axios";
import {
  API_HOST_PREFIX,
  onGlobalSuccess,
  onGlobalError,
} from "./serviceHelpers";

const endpoint = `${API_HOST_PREFIX}/api/shippingpolicies`;

const getAllShippingPolicies = () => {
  const config = {
    method: "GET",
    url: `${endpoint}/all`,
    withCredentials: true,
    crossdomain: true,
    headers: { "Content-Type": "application/json" },
  };

  return axios(config).then(onGlobalSuccess).catch(onGlobalError);
};

const request = (method, path, data) => axios({method, url: endpoint + path, data, withCredentials: true}).then(onGlobalSuccess).catch(onGlobalError);
const shippingPolicyService = {
  getAllShippingPolicies,
  listManaged: () => request("GET", "/manage"),
  createManaged: (model) => request("POST", "/manage", model),
  deleteManaged: (id, retireMapped = false) => request("DELETE", "/manage/" + id + (retireMapped ? "?retireMapped=true" : "")),
  createCollection: (id) => request("POST", "/" + id + "/shopify-collection"),
};
export default shippingPolicyService;
