import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Contact from "./Contact";
import contact from "../service/contactService";
jest.mock("../service/contactService", () => ({sendContactMessage: jest.fn()}));
jest.mock("toastr", () => ({success: jest.fn(), error: jest.fn()}));
test("part offer sends structured price and listing ID", async () => {
  contact.sendContactMessage.mockResolvedValue({});
  render(<MemoryRouter initialEntries={["/contact?inquiryType=offer&partId=42&subject=Private%20offer&message=Please%20consider%20my%20offer"]}><Contact /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Name"),{target:{value:"Example Buyer"}});
  fireEvent.change(screen.getByLabelText("Email"),{target:{value:"buyer@example.com"}});
  fireEvent.change(screen.getByLabelText("Your offer (USD)"),{target:{value:"75.25"}});
  fireEvent.click(screen.getByRole("button",{name:"Submit Offer"}));
  await waitFor(() => expect(contact.sendContactMessage).toHaveBeenCalledWith(expect.objectContaining({inquiryType:"offer",partId:42,offerAmount:75.25})));
});
