<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'public_id',
    'organization_id',
    'curriculum_adoption_id',
    'curriculum_adoption_revision_id',
    'curriculum_version_id',
    'institution_config_revision_id',
    'code_hash',
    'created_by',
    'revoked_by',
    'revoked_at',
])]
class AcademyStudentAccessCode extends Model
{
    use HasFactory;

    protected function casts(): array
    {
        return ['revoked_at' => 'datetime'];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function adoption(): BelongsTo
    {
        return $this->belongsTo(CurriculumAdoption::class, 'curriculum_adoption_id');
    }

    public function adoptionRevision(): BelongsTo
    {
        return $this->belongsTo(CurriculumAdoptionRevision::class, 'curriculum_adoption_revision_id');
    }

    public function curriculumVersion(): BelongsTo
    {
        return $this->belongsTo(CurriculumVersion::class);
    }

    public function configurationRevision(): BelongsTo
    {
        return $this->belongsTo(InstitutionConfigRevision::class, 'institution_config_revision_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function revoker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'revoked_by');
    }
}
