import React, { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toastr from "toastr";
import contactService from "../service/contactService";
import "./Contact.css";

const initialFormData = {
  inquiryType: "general",
  name: "",
  email: "",
  phone: "",
  subject: "",
  message: "",
  offerAmount: "",
};

const inquiryOptions = [
  { value: "general", label: "General Question" },
  { value: "parts", label: "Part Inquiry" },
  { value: "orders", label: "Order Question" },
  { value: "returns", label: "Return / Refund Request" },
  { value: "shipping", label: "Shipping Question" },
  { value: "wholesale", label: "Wholesale / Business Inquiry" },
  { value: "website", label: "Website Issue" },
];

const createSubmissionId = () => {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
    /[xy]/g,
    (character) => {
      const random = Math.floor(Math.random() * 16);
      const value = character === "x" ? random : (random & 0x3) | 0x8;
      return value.toString(16);
    },
  );
};

function Contact() {
  const [searchParams] = useSearchParams();
  const partIdParam = searchParams.get("partId");
  const partId = /^\d+$/.test(partIdParam || "")
    ? Number(partIdParam)
    : null;

  const validPartId = Number.isInteger(partId) && partId > 0 && partId <= 2147483647;
  const [formData, setFormData] = useState(() => ({
    ...initialFormData,
    inquiryType: searchParams.get("inquiryType") === "offer" && !validPartId ? "general" : searchParams.get("inquiryType") || initialFormData.inquiryType,
    subject: searchParams.get("subject") || "",
    message: searchParams.get("message") || "",
  }));
  const isOffer = formData.inquiryType === "offer";
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submissionIdRef = useRef(createSubmissionId());

  const onFormFieldChange = (event) => {
    const { name, value } = event.target;

    setFormData((prevState) => ({
      ...prevState,
      [name]: value,
    }));
  };

  const validateForm = () => {
    if (!formData.inquiryType) {
      toastr.error("Please select an inquiry type.");
      return false;
    }

    if (isOffer && (!validPartId || !/^\d+(\.\d{1,2})?$/.test(formData.offerAmount) || Number(formData.offerAmount) <= 0 || Number(formData.offerAmount) > 999999999.99)) {
      toastr.error("Enter a positive offer in USD with at most two decimal places for an available part.");
      return false;
    }

    if (!formData.name.trim()) {
      toastr.error("Please enter your name.");
      return false;
    }

    if (!formData.email.trim()) {
      toastr.error("Please enter your email.");
      return false;
    }

    if (!formData.subject.trim()) {
      toastr.error("Please enter a subject.");
      return false;
    }

    if (!formData.message.trim() || formData.message.trim().length < 10) {
      toastr.error("Please enter a message with at least 10 characters.");
      return false;
    }

    return true;
  };

  const buildPayload = () => {
    return {
      clientSubmissionId: submissionIdRef.current,
      inquiryType: formData.inquiryType,
      name: formData.name.trim(),
      email: formData.email.trim(),
      phone: formData.phone.trim(),
      subject: formData.subject.trim(),
      message: formData.message.trim(),
      partId,
      offerAmount: isOffer ? Number(formData.offerAmount) : null,
    };
  };

  const onSubmitContactForm = (event) => {
    event.preventDefault();

    if (isSubmitting || !validateForm()) {
      return;
    }

    setIsSubmitting(true);

    contactService
      .sendContactMessage(buildPayload())
      .then(onSendContactMessageSuccess)
      .catch(onSendContactMessageError)
      .finally(() => setIsSubmitting(false));
  };

  const onSendContactMessageSuccess = () => {
    toastr.success(isOffer ? "Your offer has been sent for review." : "Your message has been sent.");
    setFormData(initialFormData);
    submissionIdRef.current = createSubmissionId();
  };

  const onSendContactMessageError = (error) => {
    console.error("Contact form error:", error);
    toastr.error("Unable to send your message right now. Please try again.");
  };

  return (
    <div className="contact-page">
      <section className="contact-hero">
        <h1>{isOffer ? "Make an Offer" : "Contact Us"}</h1>
        <p>Send us a message and we will route it to the right department.</p>
      </section>

      <section className="contact-content">
        <form className="contact-form" onSubmit={onSubmitContactForm}>
          <div className="contact-form-group">
            <label htmlFor="inquiryType">What can we help you with?</label>
            <select
              id="inquiryType"
              name="inquiryType"
              value={formData.inquiryType}
              onChange={onFormFieldChange}
            >
              {(validPartId ? [...inquiryOptions, { value: "offer", label: "Make an Offer" }] : inquiryOptions).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="contact-form-row">
            <div className="contact-form-group">
              <label htmlFor="name">Name</label>
              <input
                id="name"
                name="name"
                type="text"
                value={formData.name}
                onChange={onFormFieldChange}
                placeholder="Your name"
              />
            </div>

            <div className="contact-form-group">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                value={formData.email}
                onChange={onFormFieldChange}
                placeholder="you@example.com"
              />
            </div>
          </div>

          <div className="contact-form-row">
            <div className="contact-form-group">
              <label htmlFor="phone">Phone optional</label>
              <input
                id="phone"
                name="phone"
                type="text"
                value={formData.phone}
                onChange={onFormFieldChange}
                placeholder="Optional"
              />
            </div>

            <div className="contact-form-group">
              <label htmlFor="subject">Subject</label>
              <input
                id="subject"
                name="subject"
                type="text"
                value={formData.subject}
                onChange={onFormFieldChange}
                placeholder="How can we help?"
              />
            </div>
          </div>

          {isOffer && (
            <div className="contact-form-group">
              <p>Part listing #{partId} · Offer for one unit. Shipping and taxes are not included.</p>
              <label htmlFor="offerAmount">Your offer (USD)</label>
              <input id="offerAmount" name="offerAmount" type="number" min="0.01" max="999999999.99" step="0.01" required value={formData.offerAmount} onChange={onFormFieldChange} />
              <p>Submitting an offer does not reserve the part or create a sale. Our sales team will contact you directly.</p>
            </div>
          )}
          <div className="contact-form-group">
            <label htmlFor="message">Message</label>
            <textarea
              id="message"
              name="message"
              value={formData.message}
              onChange={onFormFieldChange}
              placeholder="Tell us what you need help with..."
              rows="7"
            />
          </div>

          <button
            className="contact-submit-button"
            type="submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Sending..." : isOffer ? "Submit Offer" : "Send Message"}
          </button>
        </form>

        <aside className="contact-info-card">
          <div className="contact-return-card">
            <h2>Need to request a return?</h2>
            <p>
              Start a return request here. You will be able to enter your order
              information, select a return reason, and upload proof photos if
              required.
            </p>

            <Link className="contact-return-link" to="/returns/request">
              Start Return Request
            </Link>
          </div>
          <h2>Company Contact</h2>
          <p>
            Choose the best inquiry type and your message will be routed to the
            correct inbox.
          </p>

          <div className="contact-info-line">
            <strong>Phone:</strong>
            <a href="tel:+19498610516">1 (949) 861-0516</a>
          </div>

          <div className="contact-info-line">
            <strong>Email:</strong>
            <a href="mailto:GRandSonsparts@gmail.com">
              GRandSonsparts@gmail.com
            </a>
          </div>

          <div className="contact-info-line">
            <strong>Mailing Address:</strong>
            <span>GR&amp;Sons (dporschepartsman)</span>
            <span>30025 Alicia Pkwy #563</span>
            <span>Laguna Niguel, CA 92677</span>
          </div>
        </aside>
      </section>
    </div>
  );
}

export default Contact;
