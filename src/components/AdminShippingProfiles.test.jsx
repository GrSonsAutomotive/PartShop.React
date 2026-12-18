import React from "react";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminShippingProfiles from "./AdminShippingProfiles";
import shipping from "../service/shippingPolicyService";
import login from "../service/loginService";
import axios from "axios";
jest.mock("axios", () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock("../service/serviceHelpers", () => ({ API_HOST_PREFIX: "https://example.invalid" }));
jest.mock("../service/shippingPolicyService", () => ({ listManaged: jest.fn(), createManaged: jest.fn(), deleteManaged: jest.fn(), createCollection: jest.fn() }));
jest.mock("../service/loginService", () => ({ getCurrentUser: jest.fn() }));
beforeEach(() => {
  jest.resetAllMocks();
  axios.get.mockImplementation(url => Promise.resolve({data: url.endsWith("markets-preflight") ? {shop:"gr-sons-shipping-dev.myshopify.com",readMarkets:true,writeMarkets:true,marketDrivenShipping:true,writesEnabled:true} : {item:[]}}));
  login.getCurrentUser.mockResolvedValue({item:{roleName:"AdminHigh"}});
  shipping.listManaged.mockResolvedValue({item:[{id:1,name:"In use",partCount:1,jobCount:0},{id:2,name:"Unused",partCount:0,jobCount:0},{id:3,name:"Mapped",partCount:0,jobCount:0,shopifyShippingCollectionGid:"gid://shopify/Collection/1"}]});
  shipping.deleteManaged.mockResolvedValue({});
});
test("blocks referenced policies and confirms deletion of unused local policy", async () => {
  render(<MemoryRouter><AdminShippingProfiles /></MemoryRouter>);
  expect(await screen.findByRole("button",{name:"Delete In use"})).toBeDisabled();
  expect(screen.getByRole("button",{name:"Retire Mapped"})).toBeEnabled();
  fireEvent.click(screen.getByRole("button",{name:"Delete Unused"}));
  fireEvent.click(screen.getByRole("button",{name:"Confirm"}));
  await waitFor(() => expect(shipping.deleteManaged).toHaveBeenCalledWith(2, false));
});
test("AdminLow cannot access management", async () => {
  login.getCurrentUser.mockResolvedValue({item:{roleName:"AdminLow"}});
  render(<MemoryRouter><AdminShippingProfiles /></MemoryRouter>);
  expect(await screen.findByText("AdminHigh permission required.")).toBeInTheDocument();
  expect(shipping.listManaged).not.toHaveBeenCalled();
  expect(axios.get).not.toHaveBeenCalled();
});

test("mapped policy retirement requires explicit confirmation", async () => {
  render(<MemoryRouter><AdminShippingProfiles /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button",{name:"Retire Mapped"}));
  expect(screen.getByText(/Shopify rates and collections are NOT deleted/)).toBeInTheDocument();
  expect(shipping.deleteManaged).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Confirm"}));
  await waitFor(() => expect(shipping.deleteManaged).toHaveBeenCalledWith(3,true));
});

test("provisions a verified checkout profile with separate rates after preflight", async () => {
  axios.get.mockImplementation(url => Promise.resolve({data: url.endsWith("markets-preflight") ?
    {shop:"gr-sons-shipping-dev.myshopify.com",readMarkets:true,writeMarkets:true,marketDrivenShipping:true,writesEnabled:true} : {item:[]}}));
  axios.post.mockResolvedValue({data:{item:{verified:true}}});
  render(<MemoryRouter><AdminShippingProfiles /></MemoryRouter>);
  await screen.findByRole("button",{name:"Delete In use"});
  expect(screen.getByRole("checkbox",{name:/Allow online checkout/})).toBeChecked();
  await screen.findByText("Shopify connected — shipping profiles ready");
  fireEvent.change(screen.getByLabelText("Domestic Economy (USD)"),{target:{value:"16"}});
  fireEvent.change(screen.getByLabelText("International Standard (USD)"),{target:{value:"18"}});
  expect(screen.getByText("16/18")).toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole("button",{name:"Create and verify Shopify shipping profile"})); });
  expect(axios.post).toHaveBeenCalledWith("https://example.invalid/api/shippingpolicies/markets-provisioning",
    {freeStandard:true,paidStandard:null,economy:16,international:18,express:50},{withCredentials:true});
  expect(await screen.findByText("Shopify rates verified and shipping profile activated.")).toBeInTheDocument();
  expect(screen.getByRole("checkbox",{name:/Allow online checkout/})).toBeChecked();
});

test("verified unused provisioned profile requests coordinated retirement only after confirmation", async () => {
  shipping.listManaged.mockResolvedValue({item:[{id:26,name:"16/18",partCount:0,jobCount:0,allowsOnlineCheckout:true,shopifyShippingCollectionGid:"gid://shopify/Collection/1"}]});
  axios.get.mockImplementation(url => Promise.resolve({data: url.endsWith("markets-preflight") ?
    {shop:"gr-sons-shipping-dev.myshopify.com",readMarkets:true,writeMarkets:true,marketDrivenShipping:true,writesEnabled:true} :
    {item:[{id:26,name:"16/18",stage:"Verified",isActive:true}]} }));
  axios.post.mockResolvedValue({data:{item:{retired:true}}});
  render(<MemoryRouter><AdminShippingProfiles /></MemoryRouter>);
  await screen.findByText("16/18");
  await screen.findByText("Shopify connected — shipping profiles ready");
  fireEvent.click(await screen.findByRole("button",{name:"Retire 16/18"}));
  expect(screen.getByRole("heading",{name:"Delete unused profile and Shopify rates?"})).toBeInTheDocument();
  expect(axios.post).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(screen.getByRole("button",{name:"Confirm"})); });
  expect(axios.post).toHaveBeenCalledWith("https://example.invalid/api/shippingpolicies/markets-provisioning/26/retire",
    {confirmation:"DELETE_UNUSED_SHOPIFY_SHIPPING_PROFILE"},{withCredentials:true});
  expect(shipping.deleteManaged).not.toHaveBeenCalled();
});

test("automatically checks on entry and blocks online creation while pending or failed; retry works", async () => {
  let rejectCheck;
  const pending = new Promise((_,reject) => { rejectCheck = reject; });
  axios.get.mockReturnValueOnce(pending);
  render(<MemoryRouter><AdminShippingProfiles /></MemoryRouter>);
  await screen.findByText("Checking Shopify connection…");
  await waitFor(() => expect(axios.get).toHaveBeenCalled());
  expect(screen.getByRole("checkbox",{name:/Allow online checkout/})).toBeChecked();
  expect(screen.getByRole("button",{name:"Create and verify Shopify shipping profile"})).toBeDisabled();
  await act(async () => { rejectCheck(new Error("offline")); });
  expect(await screen.findByText("Shopify setup needs attention")).toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Create and verify Shopify shipping profile"})).toBeDisabled();
  fireEvent.click(screen.getByRole("button",{name:"Recheck connection"}));
  await screen.findByText("Shopify connected — shipping profiles ready");
  expect(axios.post).not.toHaveBeenCalled();
});
test("contact-only profile remains available by unchecking the default", async () => {
  shipping.createManaged.mockResolvedValue({});
  render(<MemoryRouter><AdminShippingProfiles /></MemoryRouter>);
  await screen.findByText("Shopify connected — shipping profiles ready");
  fireEvent.click(screen.getByRole("checkbox",{name:/Allow online checkout/}));
  fireEvent.change(screen.getByLabelText("Profile name"),{target:{value:"Custom quote"}});
  fireEvent.click(screen.getByRole("button",{name:"Create contact-only profile"}));
  await waitFor(() => expect(shipping.createManaged).toHaveBeenCalledWith({name:"Custom quote",allowsOnlineCheckout:false}));
  expect(axios.post).not.toHaveBeenCalled();
});

test.each([false, undefined])("production preflight without explicit write authorization (%s) remains read-only", async (writesEnabled) => {
  axios.get.mockImplementation(url => Promise.resolve({data: url.endsWith("markets-preflight") ?
    {shop:"bx7ns0-2i.myshopify.com",readMarkets:true,writeMarkets:true,marketDrivenShipping:true,writesEnabled} : {item:[]}}));
  render(<MemoryRouter><AdminShippingProfiles /></MemoryRouter>);
  await screen.findByText("Shopify setup needs attention");
  expect(screen.getByRole("checkbox",{name:/Allow online checkout/})).toBeChecked();
  expect(screen.getByRole("button",{name:"Create and verify Shopify shipping profile"})).toBeDisabled();
  expect(axios.post).not.toHaveBeenCalled();
});

test("late retirement failure offers explicit recovery and never recreates automatically", async () => {
  axios.get.mockImplementation(url => Promise.resolve({data: url.endsWith("markets-preflight") ?
    {shop:"gr-sons-shipping-dev.myshopify.com",readMarkets:true,writeMarkets:true,marketDrivenShipping:true,writesEnabled:true} :
    {item:[{id:26,name:"16/18",stage:"ReviewRequired:Collection",isActive:false}]} }));
  axios.post.mockResolvedValue({data:{item:{retired:true}}});
  render(<MemoryRouter><AdminShippingProfiles /></MemoryRouter>);
  await screen.findByText("Shopify connected — shipping profiles ready");
  fireEvent.click(screen.getByRole("button",{name:"Complete retirement"}));
  expect(screen.getByRole("heading",{name:"Complete interrupted retirement?"})).toBeInTheDocument();
  expect(axios.post).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(screen.getByRole("button",{name:"Confirm"})); });
  expect(axios.post).toHaveBeenCalledWith("https://example.invalid/api/shippingpolicies/markets-provisioning/26/reconcile-retirement",
    {confirmation:"RECONCILE_UNUSED_SHOPIFY_SHIPPING_PROFILE"},{withCredentials:true});
  expect(await screen.findByText("Retirement completed and verified. The profile name can be reused.")).toBeInTheDocument();
});
