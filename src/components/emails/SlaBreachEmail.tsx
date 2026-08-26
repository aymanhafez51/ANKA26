import React from 'react';
import { APP_NAME } from '@/config/site';

interface SlaBreachEmailProps {
  ticketId: string;
  customerName: string;
  reason: string;
  slaDueDate: string; // Formatted date string
  ticketLink: string;
}

export const SlaBreachEmailTemplate = ({
  ticketId,
  customerName,
  reason,
  slaDueDate,
  ticketLink,
}: SlaBreachEmailProps) => {
  const containerStyle: React.CSSProperties = {
    fontFamily: 'Arial, sans-serif',
    lineHeight: '1.6',
    color: '#333',
    backgroundColor: '#f4f4f4',
    margin: '0',
    padding: '20px',
  };

  const contentStyle: React.CSSProperties = {
    maxWidth: '600px',
    margin: '0 auto',
    backgroundColor: '#ffffff',
    padding: '30px',
    borderRadius: '8px',
    border: '1px solid #ddd',
  };

  const headerStyle: React.CSSProperties = {
    backgroundColor: '#d9534f', // Destructive red color
    color: '#ffffff',
    padding: '15px',
    textAlign: 'center',
    borderRadius: '8px 8px 0 0',
  };

  const headingStyle: React.CSSProperties = {
    margin: '0',
    fontSize: '24px',
  };

  const bodyStyle: React.CSSProperties = {
    padding: '20px 0',
  };

  const paragraphStyle: React.CSSProperties = {
    marginBottom: '15px',
  };
  
  const detailItemStyle: React.CSSProperties = {
    marginBottom: '10px',
  };

  const strongStyle: React.CSSProperties = {
    color: '#555',
  };

  const linkStyle: React.CSSProperties = {
    display: 'inline-block',
    backgroundColor: '#262f6e', // Primary purple color
    color: '#ffffff',
    padding: '12px 25px',
    textDecoration: 'none',
    borderRadius: '5px',
    fontWeight: 'bold',
    marginTop: '15px',
  };
  
  const footerStyle: React.CSSProperties = {
    marginTop: '20px',
    textAlign: 'center',
    fontSize: '12px',
    color: '#777',
  };


  return (
    <div style={containerStyle}>
      <div style={contentStyle}>
        <div style={headerStyle}>
          <h1 style={headingStyle}>SLA Breach Alert</h1>
        </div>
        <div style={bodyStyle}>
          <p style={paragraphStyle}>This is an automated notification to inform you that a ticket has breached its Service Level Agreement (SLA).</p>
          <p style={paragraphStyle}>Please review the ticket details below and take appropriate action immediately.</p>
          <hr style={{ border: 'none', borderTop: '1px solid #eee', margin: '20px 0' }} />
          <div style={detailItemStyle}><strong style={strongStyle}>Ticket ID:</strong> {ticketId}</div>
          <div style={detailItemStyle}><strong style={strongStyle}>Customer:</strong> {customerName}</div>
          <div style={detailItemStyle}><strong style={strongStyle}>Reason:</strong> {reason}</div>
          <div style={detailItemStyle}><strong style={strongStyle}>SLA Due Date:</strong> {slaDueDate} (Breached)</div>
          <hr style={{ border: 'none', borderTop: '1px solid #eee', margin: '20px 0' }} />
          <p style={{ textAlign: 'center' }}>
            <a href={ticketLink} style={linkStyle} target="_blank" rel="noopener noreferrer">
              View Ticket Details
            </a>
          </p>
        </div>
        <div style={footerStyle}>
          <p>This is an automated message from {APP_NAME}.</p>
          <p>&copy; {new Date().getFullYear()} {APP_NAME}. All rights reserved.</p>
        </div>
      </div>
    </div>
  );
};


// Example usage for previewing in Storybook or a debug page
export const SampleSlaBreachEmail = () => (
    <SlaBreachEmailTemplate
        ticketId="Ticket-12345"
        customerName="John Doe"
        reason="Product Not Working"
        slaDueDate="October 26, 2023, 10:00 AM"
        ticketLink="/app/tickets/Ticket-12345"
    />
);
