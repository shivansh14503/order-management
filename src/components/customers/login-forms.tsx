import { createLogin, resetPassword } from "@/app/admin/customers/actions";
import { SaveForm } from "@/components/admin/save-form";
import { Button } from "@/components/ui/button";
import { FieldBox, Input, Select } from "@/components/ui/inputs";
import { cn } from "@/lib/cn";
import { MAX_TEXT } from "@/lib/limits";
import { PASSWORD_MIN } from "@/lib/validate";

/** A new login: for a partner when there is a customer, else for the team. */
export function NewLoginForm({ customerId }: { customerId?: string }) {
  return (
    <SaveForm check={customerId ? "partnerLogin" : "teamLogin"} action={createLogin} clear className={cn("mt-4 grid items-start gap-2 sm:grid-cols-2", !customerId && "lg:grid-cols-5")}>
      {customerId ? <input type="hidden" name="customerId" value={customerId} /> : null}
      <FieldBox>
        <Input name="name" placeholder="Name" aria-label="Name" maxLength={MAX_TEXT.name} autoComplete="off" />
      </FieldBox>
      <FieldBox>
        <Input name="email" type="email" placeholder="Email" aria-label="Email" maxLength={MAX_TEXT.email} autoComplete="off" />
      </FieldBox>
      <FieldBox>
        <Input name="password" type="text" placeholder={`Password (${PASSWORD_MIN}+ characters)`} aria-label="Password" autoComplete="off" />
      </FieldBox>
      {customerId ? null : (
        <FieldBox>
          <Select name="role" aria-label="Role" defaultValue="STAFF">
            <option value="STAFF">Staff</option>
            <option value="ADMIN">Admin</option>
          </Select>
        </FieldBox>
      )}
      <Button type="submit" size="sm">
        {customerId ? "Create login" : "Add team member"}
      </Button>
    </SaveForm>
  );
}

export function NewPasswordForm({ userId }: { userId: string }) {
  return (
    <SaveForm check="newPassword" action={resetPassword} clear className="mt-2 flex items-start gap-2">
      <input type="hidden" name="id" value={userId} />
      <FieldBox>
        <Input name="password" type="text" placeholder={`${PASSWORD_MIN}+ characters`} aria-label="New password" autoComplete="off" />
      </FieldBox>
      <Button type="submit" size="sm">
        Set
      </Button>
    </SaveForm>
  );
}
