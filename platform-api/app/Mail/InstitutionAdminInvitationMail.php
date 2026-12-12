<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class InstitutionAdminInvitationMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $institutionName,
        public readonly string $acceptUrl,
        public readonly string $expiresAt,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "ORCODE invitation: {$this->institutionName}");
    }

    public function content(): Content
    {
        return new Content(view: 'emails.institution-admin-invitation');
    }

    /** @return list<never> */
    public function attachments(): array
    {
        return [];
    }
}
