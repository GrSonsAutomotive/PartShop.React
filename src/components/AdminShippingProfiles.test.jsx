import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminShippingProfiles from "./AdminShippingProfiles";
import shipping from "../service/shippingPolicyService";
import login from "../service/loginService";
jest.mock("../service/shippingPolicyService", () => ({ listManaged: jest.fn(), createManaged: jest.fn(), deleteManaged: jest.fn(), createCollection: jest.fn() }));
jest.mock("../service/loginService", () => ({ getCurrentUser: jest.fn() }));
beforeEach(() => {
  jest.clearAllMocks();
  login.getCurrentUser.mockResolvedValue({item:{roleName:"AdminHigh"}});
  shipping.listManaged.mockResolvedValue({item:[{id:1,name:"In use",partCount:1,jobCount:0},{id:2,name:"Unused",partCount:0,jobCount:0},{id:3,name:"Mapped",partCount:0,jobCount:0,shopifyShippingCollectionGid:"gid://shopify/Collection/1"}]});
  shipping.deleteManaged.mockResolvedValue({});
});
test("blocks referenced and mapped policies and confirms deletion of unused local policy", async () => {
  render(<MemoryRouter><AdminShippingProfiles /></MemoryRouter>);
  expect(await screen.findByRole("button",{name:"Delete In use"})).toBeDisabled();
  expect(screen.getByRole("button",{name:"Delete Mapped"})).toBeDisabled();
  fireEvent.click(screen.getByRole("button",{name:"Delete Unused"}));
  fireEvent.click(screen.getByRole("button",{name:"Confirm"}));
  await waitFor(() => expect(shipping.deleteManaged).toHaveBeenCalledWith(2));
});
test("AdminLow cannot access management", async () => {
  login.getCurrentUser.mockResolvedValue({item:{roleName:"AdminLow"}});
  render(<MemoryRouter><AdminShippingProfiles /></MemoryRouter>);
  expect(await screen.findByText("AdminHigh permission required.")).toBeInTheDocument();
  expect(shipping.listManaged).not.toHaveBeenCalled();
});
