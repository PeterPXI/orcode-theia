<?php

namespace App\Models;

use Database\Factories\InstitutionCurriculumOverrideFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['institution_config_revision_id', 'curriculum_activity_id', 'field_code', 'value', 'created_by'])]
class InstitutionCurriculumOverride extends Model
{
    /** @use HasFactory<InstitutionCurriculumOverrideFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'value' => 'array',
        ];
    }

    public function configRevision(): BelongsTo
    {
        return $this->belongsTo(InstitutionConfigRevision::class, 'institution_config_revision_id');
    }

    public function activity(): BelongsTo
    {
        return $this->belongsTo(CurriculumActivity::class, 'curriculum_activity_id');
    }
}
